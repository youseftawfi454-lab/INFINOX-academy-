'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  Laptop,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { videoApi } from '@/lib/api/services';
import { API_BASE_URL, assertNoRawVideoUrl, isProblemDetailsError } from '@/lib/api/http-client';
import { createPortalHttpClient } from '@/portals/shared/portal-http-client';
import type { ActiveVideoSessionItem, PlaybackSessionResponse } from '@/lib/api/types';
import { useLocale } from '@/lib/i18n/locale-context';
import { getOrCreateDeviceFingerprint } from '@/lib/security/device-fingerprint';
import { createProtectedHlsLoader } from '@/lib/video/protected-hls-loader';
import { decodeMaskKeyBase64 } from '@/lib/video/stream-envelope';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import {
  PLAYER_AUTO_HIDE_MS,
  clampSeekTime,
  formatVideoClock,
  getBufferedPercentFromRanges,
  getPlayerCenterCueMotionProps,
  getPlayerControlsBarMotionProps,
  getPlayerDrawerMotionProps,
  getPlayerFrameEntranceProps,
  getPlayerOverlayMotionProps,
  getPlayerPopoverMotionProps,
  getProgressPercent,
} from './player-motion';

const adminVideoClient = createPortalHttpClient('ADMINISTRATION');

function resolvePlaybackManifestUrl(manifestUrl: string): string {
  const trimmed = manifestUrl.trim();
  if (trimmed.startsWith('/')) {
    if (API_BASE_URL.startsWith('http://') || API_BASE_URL.startsWith('https://')) {
      try {
        const apiOrigin = new URL(API_BASE_URL).origin;
        return `${apiOrigin}${trimmed}`;
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  return trimmed;
}

interface HlsQualityLevel {
  index: number;
  height: number;
  label: string;
}

type CenterCueKind = 'play' | 'pause' | 'back10' | 'forward10';

export function ProtectedVideoPlayer({
  lessonId,
  title,
  portalType = 'CLIENTS',
  onProgressTick,
  onSessionReady,
}: {
  lessonId: string;
  title: string;
  portalType?: 'CLIENTS' | 'ADMINISTRATION';
  onProgressTick?: (currentSeconds: number, durationSeconds: number) => void;
  onSessionReady?: (sessionId: string) => void;
}) {
  const { locale, messages } = useLocale();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const watermarkRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const qualityMenuRef = useRef<HTMLDivElement | null>(null);
  const hideControlsTimerRef = useRef<number | null>(null);
  const cueTimerRef = useRef<number | null>(null);
  const hlsRef = useRef<{
    destroy: () => void;
    currentLevel: number;
  } | null>(null);
  const activeSessionRef = useRef<{ sessionId: string; sessionToken: string } | null>(null);
  const licenseTokenRef = useRef<string>('');
  const maskKeyBytesRef = useRef<Uint8Array | null>(null);
  const serverClockOffsetRef = useRef<number>(0);

  const [session, setSession] = useState<PlaybackSessionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [sessionTerminatedReason, setSessionTerminatedReason] = useState<string | null>(null);
  const [focusLostWarning, setFocusLostWarning] = useState(false);
  const [tamperWarning, setTamperWarning] = useState(false);
  const [watermarkNonce, setWatermarkNonce] = useState(0);
  const [watermarkPos, setWatermarkPos] = useState<{ top: number; left: number; opacity: number }>({
    top: 18,
    left: 16,
    opacity: 0.28,
  });
  const [liveServerTime, setLiveServerTime] = useState('');

  const [videoReady, setVideoReady] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.9);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPercent, setBufferedPercent] = useState(0);
  const [hoverSeek, setHoverSeek] = useState<{ percent: number; time: number } | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [qualities, setQualities] = useState<HlsQualityLevel[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<number>(-1);
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);
  const [controlsAwake, setControlsAwake] = useState(true);
  const [controlsHovered, setControlsHovered] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [centerCue, setCenterCue] = useState<{ id: number; kind: CenterCueKind } | null>(null);

  const [devicesOpen, setDevicesOpen] = useState(false);
  const [activeDevices, setActiveDevices] = useState<ActiveVideoSessionItem[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [devicesError, setDevicesError] = useState<unknown>(null);

  const deviceFingerprintRef = useRef<string>('');
  if (!deviceFingerprintRef.current && typeof window !== 'undefined') {
    deviceFingerprintRef.current = getOrCreateDeviceFingerprint();
  }

  const triggerCenterCue = useCallback((kind: CenterCueKind) => {
    setCenterCue((prev) => ({ id: (prev?.id ?? 0) + 1, kind }));
    if (cueTimerRef.current) window.clearTimeout(cueTimerRef.current);
    cueTimerRef.current = window.setTimeout(() => {
      setCenterCue(null);
    }, 520);
  }, []);

  const revealControls = useCallback(() => {
    setControlsAwake(true);
    if (hideControlsTimerRef.current) {
      window.clearTimeout(hideControlsTimerRef.current);
      hideControlsTimerRef.current = null;
    }
    hideControlsTimerRef.current = window.setTimeout(() => {
      setControlsAwake(false);
    }, PLAYER_AUTO_HIDE_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
      if (cueTimerRef.current) window.clearTimeout(cueTimerRef.current);
    };
  }, []);

  const updateBufferedProgress = useCallback((video: HTMLVideoElement) => {
    const ranges: Array<{ start: number; end: number }> = [];
    for (let i = 0; i < video.buffered.length; i += 1) {
      ranges.push({ start: video.buffered.start(i), end: video.buffered.end(i) });
    }
    const effectiveDuration =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : duration;
    setBufferedPercent(getBufferedPercentFromRanges(ranges, video.currentTime, effectiveDuration));
  }, [duration]);

  const teardownMedia = useCallback(() => {
    if (hlsRef.current) {
      try {
        hlsRef.current.destroy();
      } catch {
        // Ignore teardown errors.
      }
      hlsRef.current = null;
    }
    const video = videoRef.current;
    if (video) {
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {
        // Ignore reset errors.
      }
    }
    setIsPlaying(false);
  }, []);

  const revokeCurrentSession = useCallback(async (keepalive = false) => {
    const active = activeSessionRef.current;
    activeSessionRef.current = null;
    if (!active) return;
    try {
      if (portalType === 'ADMINISTRATION') {
        await adminVideoClient.request(`/video-sessions/${encodeURIComponent(active.sessionId)}`, {
          method: 'DELETE',
          keepalive,
        });
      } else {
        await videoApi.revokeSession(active.sessionId, keepalive);
      }
    } catch {
      // Session may already be expired or evicted.
    }
  }, [portalType]);

  const initializeSession = useCallback(async () => {
    setError(null);
    setSessionTerminatedReason(null);
    setTamperWarning(false);
    setVideoReady(false);
    setIsBuffering(false);
    setBufferedPercent(0);
    setCurrentTime(0);
    setQualityMenuOpen(false);
    setLoading(true);
    maskKeyBytesRef.current = null;
    licenseTokenRef.current = '';
    teardownMedia();
    await revokeCurrentSession(false);

    try {
      const fingerprint = deviceFingerprintRef.current || getOrCreateDeviceFingerprint();
      deviceFingerprintRef.current = fingerprint;
      const created =
        portalType === 'ADMINISTRATION'
          ? await adminVideoClient.request<PlaybackSessionResponse>(
              `/lessons/${encodeURIComponent(lessonId)}/playback-session`,
              {
                method: 'POST',
                body: { deviceFingerprint: fingerprint, platform: 'WEB' },
              },
            )
          : await videoApi.createPlaybackSession(lessonId, fingerprint);
      // Defense-in-depth verification: block any non-encrypted raw video format before attaching.
      assertNoRawVideoUrl(created.playback.manifestUrl);

      const decodedMaskKey = created.playback.maskKey
        ? decodeMaskKeyBase64(created.playback.maskKey)
        : null;
      if (!decodedMaskKey) {
        throw new Error(messages.videoPlayer.hlsUnsupported);
      }

      const serverTs = Date.parse(created.watermark.serverTimestamp);
      if (Number.isFinite(serverTs)) {
        serverClockOffsetRef.current = serverTs - Date.now();
        setLiveServerTime(new Date(serverTs).toISOString().replace('T', ' ').slice(0, 19) + ' UTC');
      }

      activeSessionRef.current = {
        sessionId: created.sessionId,
        sessionToken: created.sessionToken,
      };
      licenseTokenRef.current = created.playback.licenseToken ?? '';
      maskKeyBytesRef.current = decodedMaskKey;
      setDuration(created.playback.durationSeconds || 0);
      setSession(created);
      setWatermarkNonce((n) => n + 1);
      onSessionReady?.(created.sessionId);
    } catch (err) {
      maskKeyBytesRef.current = null;
      setSession(null);
      setError(err);
      if (isProblemDetailsError(err) && err.code === 'VIDEO_DEVICE_LIMIT_EXCEEDED') {
        setSessionTerminatedReason(messages.videoPlayer.deviceLimitTitle);
      }
    } finally {
      setLoading(false);
    }
  }, [lessonId, messages.videoPlayer.deviceLimitTitle, messages.videoPlayer.hlsUnsupported, onSessionReady, portalType, revokeCurrentSession, teardownMedia]);

  useEffect(() => {
    void initializeSession();
    return () => {
      teardownMedia();
      void revokeCurrentSession(true);
    };
  }, [initializeSession, revokeCurrentSession, teardownMedia]);

  // Attach encrypted HLS stream strictly via hls.js + MSE/ManagedMediaSource using our
  // custom POST binary-envelope loader (zero plain .m3u8 fallback).
  useEffect(() => {
    if (!session || !videoRef.current) return;
    const video = videoRef.current;
    const manifestUrl = resolvePlaybackManifestUrl(session.playback.manifestUrl);
    licenseTokenRef.current = session.playback.licenseToken ?? '';
    if (session.playback.maskKey) {
      try {
        maskKeyBytesRef.current = decodeMaskKeyBase64(session.playback.maskKey);
      } catch {
        maskKeyBytesRef.current = null;
      }
    }
    let cancelled = false;

    const mountHls = async () => {
      assertNoRawVideoUrl(manifestUrl);
      try {
        const hlsModule = await import('hls.js');
        const Hls = hlsModule.default;
        if (cancelled) return;

        if (!maskKeyBytesRef.current) {
          setError(new Error(messages.videoPlayer.hlsUnsupported));
          return;
        }

        if (Hls.isSupported()) {
          const ProtectedHlsLoader = createProtectedHlsLoader({
            getSessionId: () => activeSessionRef.current?.sessionId ?? session.sessionId,
            getLicenseToken: () => licenseTokenRef.current,
            getMaskKeyBytes: () => maskKeyBytesRef.current,
          });

          const instance = new Hls({
            enableWorker: true,
            lowLatencyMode: false,
            progressive: false,
            preferManagedMediaSource: true,
            loader: ProtectedHlsLoader,
          });

          instance.on(Hls.Events.MANIFEST_PARSED, (_event: unknown, data: { levels?: Array<{ height: number }> }) => {
            if (!data.levels || data.levels.length === 0) return;
            const parsedLevels: HlsQualityLevel[] = data.levels.map((lvl, idx) => ({
              index: idx,
              height: lvl.height || 0,
              label: lvl.height ? `${lvl.height}p` : `L${idx + 1}`,
            }));
            setQualities(parsedLevels);
            setSelectedQuality(-1);
          });

          instance.on(Hls.Events.ERROR, (_event: unknown, data: { fatal?: boolean; response?: { code?: number } }) => {
            if (!data?.fatal) return;
            if (data.response?.code === 401 || data.response?.code === 403) {
              teardownMedia();
              setSessionTerminatedReason(messages.videoPlayer.sessionRevokedMessage);
            } else {
              instance.destroy();
              hlsRef.current = null;
            }
          });

          instance.loadSource(manifestUrl);
          instance.attachMedia(video);
          hlsRef.current = instance;
        } else {
          // Security limitation: Browsers without MSE/ManagedMediaSource (e.g. older iOS Safari < 17.1)
          // rely on native OS `<video src>` HLS playback, which bypasses JS network hooks and cannot
          // send custom POST `X-Stream-*` headers or unmask the binary XOR envelope in RAM.
          // We intentionally refuse to fall back to an unprotected `.m3u8` URL because doing so would
          // expose the encrypted stream directly to download managers (1DM / ADM / IDM).
          teardownMedia();
          setError(new Error(messages.videoPlayer.hlsUnsupported));
        }
      } catch {
        if (!cancelled) {
          setError(new Error(messages.videoPlayer.hlsUnsupported));
        }
      }
    };

    void mountHls();

    return () => {
      cancelled = true;
      teardownMedia();
    };
  }, [session, messages.videoPlayer.hlsUnsupported, messages.videoPlayer.sessionRevokedMessage, teardownMedia]);

  // Periodic Heartbeat enforcing maxConcurrentVideoDevices & session TTL.
  useEffect(() => {
    if (!session) return;
    const intervalId = window.setInterval(async () => {
      const active = activeSessionRef.current;
      if (!active) return;
      try {
        const renewed =
          portalType === 'ADMINISTRATION'
            ? await adminVideoClient.request<{ licenseToken?: string; maskKey?: string | null }>(
                `/video-sessions/${encodeURIComponent(active.sessionId)}/heartbeat`,
                {
                  method: 'POST',
                  body: {
                    sessionToken: active.sessionToken,
                    deviceFingerprint: deviceFingerprintRef.current,
                  },
                },
              )
            : await videoApi.heartbeat(active.sessionId, {
                sessionToken: active.sessionToken,
                deviceFingerprint: deviceFingerprintRef.current,
              });
        if (renewed.licenseToken) {
          licenseTokenRef.current = renewed.licenseToken;
        }
        if (renewed.maskKey) {
          try {
            maskKeyBytesRef.current = decodeMaskKeyBase64(renewed.maskKey);
          } catch {
            // Keep active mask key if renewed mask payload is invalid.
          }
        }
      } catch (err) {
        teardownMedia();
        activeSessionRef.current = null;
        if (isProblemDetailsError(err)) {
          if (err.code === 'VIDEO_DEVICE_LIMIT_EXCEEDED') {
            setSessionTerminatedReason(messages.videoPlayer.deviceLimitTitle);
          } else {
            setSessionTerminatedReason(messages.videoPlayer.sessionRevokedMessage);
          }
        } else {
          setSessionTerminatedReason(messages.videoPlayer.sessionRevokedMessage);
        }
        setError(err);
      }
    }, 30000);

    return () => window.clearInterval(intervalId);
  }, [portalType, session, messages.videoPlayer.deviceLimitTitle, messages.videoPlayer.sessionRevokedMessage, teardownMedia]);

  // Dynamic Watermark movement & ticking server clock.
  useEffect(() => {
    if (!session || !session.watermark.enabled) return;
    const moveMs = Math.max(3, session.watermark.moveIntervalSeconds || 10) * 1000;
    const baseOpacity = Math.min(0.65, Math.max(0.16, session.watermark.opacity || 0.28));

    const moveWatermark = () => {
      const top = 12 + Math.floor(Math.random() * 68);
      const left = 8 + Math.floor(Math.random() * 58);
      const opacity = Number((baseOpacity + (Math.random() * 0.1 - 0.05)).toFixed(2));
      setWatermarkPos({ top, left, opacity: Math.max(0.16, Math.min(0.7, opacity)) });
    };

    const tickClock = () => {
      const adjusted = new Date(Date.now() + serverClockOffsetRef.current);
      setLiveServerTime(adjusted.toISOString().replace('T', ' ').slice(0, 19) + ' UTC');
    };

    moveWatermark();
    tickClock();
    const moveTimer = window.setInterval(moveWatermark, moveMs);
    const clockTimer = window.setInterval(tickClock, 1000);

    return () => {
      window.clearInterval(moveTimer);
      window.clearInterval(clockTimer);
    };
  }, [session]);

  // MutationObserver guarding Dynamic Watermark against deletion, hiding, or style tampering.
  useEffect(() => {
    if (!session || !session.watermark.enabled) return;
    const container = containerRef.current;
    if (!container) return;

    const handleTamper = () => {
      const video = videoRef.current;
      if (video && !video.paused) {
        video.pause();
      }
      setIsPlaying(false);
      setTamperWarning(true);
      setWatermarkNonce((n) => n + 1);
      const active = activeSessionRef.current;
      void videoApi
        .reportIncident({
          incidentType: 'WATERMARK_TAMPER_DETECTED',
          accessSessionId: active?.sessionId,
          clientNote: 'Watermark DOM node modified or hidden.',
        })
        .catch(() => {});
    };

    const observer = new MutationObserver(() => {
      const node = watermarkRef.current;
      if (!node || !container.contains(node)) {
        handleTamper();
        return;
      }
      const computed = window.getComputedStyle(node);
      if (
        computed.display === 'none' ||
        computed.visibility === 'hidden' ||
        Number(computed.opacity) < 0.05
      ) {
        handleTamper();
      }
    });

    observer.observe(container, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'hidden'],
    });

    return () => observer.disconnect();
  }, [session, watermarkNonce]);

  // Auto-pause + security blur when tab loses visibility or window loses focus.
  useEffect(() => {
    const pauseAndShield = () => {
      const video = videoRef.current;
      if (video && !video.paused) {
        video.pause();
      }
      setIsPlaying(false);
      setFocusLostWarning(true);
    };

    const onVisibility = () => {
      if (document.hidden) {
        pauseAndShield();
      }
    };

    const onBlur = () => {
      if (session) {
        pauseAndShield();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
    };
  }, [session]);

  // Keep fullscreen state in sync with Escape or browser-initiated exits.
  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement === containerRef.current));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Close custom quality popover on outside click or Escape.
  useEffect(() => {
    if (!qualityMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (qualityMenuRef.current && !qualityMenuRef.current.contains(e.target as Node)) {
        setQualityMenuOpen(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQualityMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onEscape);
    };
  }, [qualityMenuOpen]);

  const seekBy = (deltaSeconds: number) => {
    const video = videoRef.current;
    if (!video || !session || sessionTerminatedReason) return;
    const effectiveDuration =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : duration;
    const next = clampSeekTime(video.currentTime + deltaSeconds, effectiveDuration);
    video.currentTime = next;
    setCurrentTime(next);
    revealControls();
    triggerCenterCue(deltaSeconds < 0 ? 'back10' : 'forward10');
  };

  const adjustVolume = (delta: number) => {
    const video = videoRef.current;
    const base = isMuted ? 0 : volume;
    const next = Math.max(0, Math.min(1, Math.round((base + delta) * 20) / 20));
    setVolume(next);
    setIsMuted(next === 0);
    if (video) {
      video.volume = next;
      video.muted = next === 0;
    }
    revealControls();
  };

  // Intercept save/inspect shortcuts and provide keyboard playback controls.
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const key = e.key.toLowerCase();
    const isModifier = e.ctrlKey || e.metaKey;
    const blockedSave = isModifier && (key === 's' || key === 'u');
    const blockedDevTools =
      e.key === 'F12' || (isModifier && e.shiftKey && (key === 'i' || key === 'j' || key === 'c'));

    if (blockedSave || blockedDevTools) {
      e.preventDefault();
      e.stopPropagation();
      void videoApi
        .reportIncident({
          incidentType: blockedSave ? 'UNAUTHORIZED_ASSET_ACCESS' : 'KEY_SCRAPING_ANOMALY',
          accessSessionId: activeSessionRef.current?.sessionId,
          clientNote: `Blocked shortcut ${key.toUpperCase()}`,
        })
        .catch(() => {});
      return;
    }

    if (!session || loading || Boolean(error) || Boolean(sessionTerminatedReason)) return;
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName?.toLowerCase();
    const isInteractiveChild = tag === 'input' || tag === 'button' || tag === 'select' || tag === 'textarea';

    if ((key === ' ' || key === 'k') && !isModifier) {
      if (key === ' ' && isInteractiveChild) return;
      e.preventDefault();
      void togglePlay();
    } else if (key === 'j' && !isModifier) {
      e.preventDefault();
      seekBy(-10);
    } else if (key === 'l' && !isModifier) {
      e.preventDefault();
      seekBy(10);
    } else if (e.key === 'ArrowLeft' && !isInteractiveChild) {
      e.preventDefault();
      seekBy(-5);
    } else if (e.key === 'ArrowRight' && !isInteractiveChild) {
      e.preventDefault();
      seekBy(5);
    } else if (e.key === 'ArrowUp' && !isInteractiveChild) {
      e.preventDefault();
      adjustVolume(0.05);
    } else if (e.key === 'ArrowDown' && !isInteractiveChild) {
      e.preventDefault();
      adjustVolume(-0.05);
    } else if (key === 'm' && !isModifier) {
      e.preventDefault();
      toggleMute();
    } else if (key === 'f' && !isModifier) {
      e.preventDefault();
      void toggleFullscreen();
    }
  };

  const togglePlay = async () => {
    const video = videoRef.current;
    if (!video || !session || sessionTerminatedReason) return;
    setFocusLostWarning(false);
    setTamperWarning(false);
    revealControls();
    try {
      if (video.paused) {
        await video.play();
        setIsPlaying(true);
        triggerCenterCue('play');
      } else {
        video.pause();
        setIsPlaying(false);
        triggerCenterCue('pause');
      }
    } catch {
      setIsPlaying(false);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video) return;
    const next = clampSeekTime(Number(e.target.value), Math.max(duration, video.duration || 0));
    video.currentTime = next;
    setCurrentTime(next);
    revealControls();
  };

  const handleTimelinePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = timelineRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || duration <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverSeek({
      percent: ratio * 100,
      time: ratio * duration,
    });
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    const next = Math.max(0, Math.min(1, Number(e.target.value)));
    setVolume(next);
    setIsMuted(next === 0);
    if (video) {
      video.volume = next;
      video.muted = next === 0;
    }
    revealControls();
  };

  const toggleMute = () => {
    const video = videoRef.current;
    const next = !isMuted;
    setIsMuted(next);
    if (video) {
      video.muted = next;
      if (!next && volume === 0) {
        setVolume(0.5);
        video.volume = 0.5;
      }
    }
    revealControls();
  };

  const handleQualityChange = (levelIndex: number) => {
    setSelectedQuality(levelIndex);
    setQualityMenuOpen(false);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
    revealControls();
  };

  const toggleFullscreen = async () => {
    const container = containerRef.current;
    if (!container) return;
    try {
      if (!document.fullscreenElement) {
        await container.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fullscreen unavailable.
    }
    revealControls();
  };

  const loadActiveDevices = async () => {
    setDevicesOpen(true);
    setDevicesError(null);
    setDevicesLoading(true);
    try {
      const list = await videoApi.listActiveSessions();
      setActiveDevices(list);
    } catch (err) {
      setDevicesError(err);
    } finally {
      setDevicesLoading(false);
    }
  };

  const handleKickDevice = async (sessionId: string) => {
    try {
      await videoApi.revokeSession(sessionId);
      setActiveDevices((prev) => prev.filter((item) => item.id !== sessionId));
      if (activeSessionRef.current?.sessionId === sessionId) {
        teardownMedia();
        activeSessionRef.current = null;
      }
    } catch (err) {
      setDevicesError(err);
    }
  };

  const hasShield = Boolean(focusLostWarning || tamperWarning || sessionTerminatedReason);
  const canShowControls = Boolean(session && !loading && !error && !sessionTerminatedReason);
  const controlsVisible =
    !canShowControls
      ? false
      : !isPlaying || controlsAwake || controlsHovered || qualityMenuOpen || focusWithin || isScrubbing;
  const topBarVisible = !isPlaying || controlsAwake || controlsHovered || qualityMenuOpen || loading || hasShield;

  const progressPct = getProgressPercent(currentTime, duration);
  const effectiveVolume = isMuted ? 0 : volume;
  const activeQualityLabel =
    selectedQuality === -1
      ? messages.videoPlayer.qualityAuto
      : qualities.find((q) => q.index === selectedQuality)?.label ?? messages.videoPlayer.qualityAuto;

  const frameMotion = getPlayerFrameEntranceProps(shouldReduceMotion);
  const overlayMotion = getPlayerOverlayMotionProps(shouldReduceMotion);
  const topBarMotion = getPlayerControlsBarMotionProps(topBarVisible, 'top', shouldReduceMotion);
  const bottomBarMotion = getPlayerControlsBarMotionProps(controlsVisible, 'bottom', shouldReduceMotion);
  const popoverMotion = getPlayerPopoverMotionProps(shouldReduceMotion);
  const cueMotion = getPlayerCenterCueMotionProps(shouldReduceMotion);
  const drawerMotion = getPlayerDrawerMotionProps(shouldReduceMotion);

  return (
    <div className="space-y-4">
      <motion.div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onContextMenu={(e) => e.preventDefault()}
        onPointerMove={() => {
          if (canShowControls) revealControls();
        }}
        onPointerLeave={() => {
          if (isPlaying && !qualityMenuOpen && !isScrubbing) {
            setControlsAwake(false);
          }
          setHoverSeek(null);
        }}
        onFocusCapture={() => {
          setFocusWithin(true);
          revealControls();
        }}
        onBlurCapture={(e) => {
          if (!containerRef.current?.contains(e.relatedTarget as Node | null)) {
            setFocusWithin(false);
          }
        }}
        initial={frameMotion.initial}
        animate={frameMotion.animate}
        transition={frameMotion.transition}
        className={`relative aspect-video w-full overflow-hidden rounded-card border border-line-dark bg-black shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)] select-none outline-none focus-visible:ring-2 focus-visible:ring-gold-cta will-change-transform ${
          canShowControls && !controlsVisible && isPlaying ? 'cursor-none' : ''
        }`}
      >
        {/* Subtle copper/amber radial ambient glow inside frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,107,0,0.08),transparent_55%)]"
        />

        {/* Encrypted HLS/MSE media element — zero static src, zero download, zero PiP */}
        <video
          ref={videoRef}
          playsInline
          controlsList="nodownload noremoteplayback noplaybackrate"
          disablePictureInPicture
          disableRemotePlayback
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => {
            if (canShowControls && !hasShield) {
              void togglePlay();
            }
          }}
          onDoubleClick={() => {
            if (canShowControls && !hasShield) {
              void toggleFullscreen();
            }
          }}
          onTimeUpdate={(e) => {
            const current = e.currentTarget.currentTime;
            setCurrentTime(current);
            updateBufferedProgress(e.currentTarget);
            if (Math.floor(current) % 10 === 0 && duration > 0) {
              onProgressTick?.(current, duration);
            }
          }}
          onProgress={(e) => updateBufferedProgress(e.currentTarget)}
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
              setDuration(e.currentTarget.duration);
            }
            updateBufferedProgress(e.currentTarget);
          }}
          onLoadedData={() => setVideoReady(true)}
          onCanPlay={() => {
            setVideoReady(true);
            setIsBuffering(false);
          }}
          onWaiting={() => setIsBuffering(true)}
          onStalled={() => setIsBuffering(true)}
          onPlaying={() => {
            setIsPlaying(true);
            setIsBuffering(false);
            setVideoReady(true);
            revealControls();
          }}
          onPlay={() => {
            setIsPlaying(true);
            revealControls();
          }}
          onPause={() => {
            setIsPlaying(false);
            setIsBuffering(false);
            setControlsAwake(true);
          }}
          onEnded={() => {
            setIsPlaying(false);
            setIsBuffering(false);
            setControlsAwake(true);
            if (duration > 0) onProgressTick?.(duration, duration);
          }}
          className={`h-full w-full bg-black object-contain transition-[filter,opacity] duration-500 ease-out ${
            videoReady ? 'opacity-100' : 'opacity-0'
          } ${hasShield ? 'blur-xl' : ''}`}
        />

        {/* Security Watermark Overlay — monitored by MutationObserver (never unmount/hide or drop opacity below 0.16) */}
        {session && session.watermark.enabled && !loading ? (
          <div
            key={`wm-${watermarkNonce}`}
            ref={watermarkRef}
            data-infinox-watermark="active"
            aria-hidden="true"
            dir="ltr"
            style={{
              top: `${watermarkPos.top}%`,
              left: `${watermarkPos.left}%`,
              opacity: watermarkPos.opacity,
              fontSize: `${Math.max(11, Math.min(20, session.watermark.fontSize || 13))}px`,
              transform: `rotate(${session.watermark.rotationDegrees ?? -16}deg)`,
            }}
            className="pointer-events-none absolute z-20 max-w-[85%] rounded px-2 py-1 font-mono font-semibold text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] transition-[top,left,opacity] duration-700"
          >
            <div className="whitespace-nowrap">
              {session.watermark.fullName} • {session.watermark.academyId8}
            </div>
            <div className="whitespace-nowrap text-[0.85em]">
              {session.watermark.maskedEmail} • {liveServerTime || session.watermark.serverTimestamp}
            </div>
          </div>
        ) : null}

        {/* Top Encrypted Indicator Bar */}
        <motion.div
          initial={topBarMotion.initial}
          animate={topBarMotion.animate}
          transition={topBarMotion.transition}
          className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between bg-gradient-to-b from-black/85 via-black/45 to-transparent px-4 py-3 text-[11px] text-white/90"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-gold-cta/30 bg-black/55 backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-gold-cta" aria-hidden="true" />
            </span>
            <span className="max-w-[240px] truncate font-medium sm:max-w-md">{title}</span>
          </div>
          {session ? (
            <span className="rounded border border-copper-amber/30 bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-copper-amber backdrop-blur-sm">
              {locale === 'ar' ? 'عرض محمي' : 'Protected'}
            </span>
          ) : null}
        </motion.div>

        {/* Subtle Buffering Indicator */}
        <AnimatePresence>
          {!loading && !hasShield && !error && isBuffering && session ? (
            <motion.div
              key="buffering"
              initial={overlayMotion.initial}
              animate={overlayMotion.animate}
              exit={overlayMotion.exit}
              transition={overlayMotion.transition}
              aria-live="polite"
              className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
            >
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-black/65 px-5 py-3.5 backdrop-blur-md">
                <Loader2 className="h-7 w-7 animate-spin text-gold-cta" aria-hidden="true" />
                <span className="text-[11px] font-medium text-white/85">
                  {messages.videoPlayer.bufferingLabel}
                </span>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Centered Paused Play Button & Transient Action Cue */}
        <AnimatePresence>
          {canShowControls && !hasShield && !isPlaying && !isBuffering ? (
            <motion.button
              key="center-play-btn"
              type="button"
              aria-label={messages.videoPlayer.playLabel}
              onClick={() => void togglePlay()}
              initial={overlayMotion.initial}
              animate={overlayMotion.animate}
              exit={overlayMotion.exit}
              transition={overlayMotion.transition}
              whileHover={shouldReduceMotion ? undefined : { scale: 1.07 }}
              whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
              className="absolute left-1/2 top-1/2 z-20 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-gold-cta/50 bg-gold-cta/95 text-ink-onGold shadow-[0_0_40px_rgba(245,196,0,0.32)] backdrop-blur-sm transition-colors hover:bg-gold-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-[72px] sm:w-[72px]"
            >
              <Play className="h-7 w-7 translate-x-[2px] fill-current sm:h-8 sm:w-8" />
            </motion.button>
          ) : null}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {centerCue && canShowControls && !hasShield && isPlaying ? (
            <motion.div
              key={centerCue.id}
              initial={cueMotion.initial}
              animate={cueMotion.animate}
              exit={cueMotion.exit}
              transition={cueMotion.transition}
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-white/15 bg-black/65 text-white backdrop-blur-md"
            >
              {centerCue.kind === 'play' ? (
                <Play className="h-6 w-6 translate-x-[1px] fill-gold-cta text-gold-cta" />
              ) : centerCue.kind === 'pause' ? (
                <Pause className="h-6 w-6 fill-gold-cta text-gold-cta" />
              ) : centerCue.kind === 'back10' ? (
                <>
                  <RotateCcw className="h-5 w-5 text-gold-cta" />
                  <span dir="ltr" className="mt-0.5 font-mono text-[10px] font-bold">
                    -10s
                  </span>
                </>
              ) : (
                <>
                  <RotateCw className="h-5 w-5 text-gold-cta" />
                  <span dir="ltr" className="mt-0.5 font-mono text-[10px] font-bold">
                    +10s
                  </span>
                </>
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Loading Overlay */}
        <AnimatePresence>
          {loading ? (
            <motion.div
              key="loading-overlay"
              initial={overlayMotion.initial}
              animate={overlayMotion.animate}
              exit={overlayMotion.exit}
              transition={overlayMotion.transition}
              className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/95 p-6 text-center"
            >
              <div className="relative flex h-14 w-14 items-center justify-center rounded-full border border-gold-cta/25 bg-gold-cta/5">
                <Loader2 className="h-8 w-8 animate-spin text-gold-cta" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-white">{messages.videoPlayer.initializing}</p>
              <p className="text-xs text-ink-secondary">{messages.videoPlayer.protectedHint}</p>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Focus Lost / Tamper / Terminated Security Shield */}
        <AnimatePresence>
          {!loading && hasShield ? (
            <motion.div
              key="security-shield"
              initial={overlayMotion.initial}
              animate={overlayMotion.animate}
              exit={overlayMotion.exit}
              transition={overlayMotion.transition}
              className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/85 p-6 text-center backdrop-blur-sm"
            >
              {sessionTerminatedReason ? (
                <ShieldAlert className="h-11 w-11 text-copper-glow" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-11 w-11 text-gold-cta" aria-hidden="true" />
              )}
              <h3 className="text-base font-bold text-white">
                {sessionTerminatedReason
                  ? sessionTerminatedReason
                  : tamperWarning
                    ? messages.videoPlayer.tamperTitle
                    : messages.videoPlayer.focusLostTitle}
              </h3>
              <p className="max-w-md text-xs leading-relaxed text-ink-secondary">
                {sessionTerminatedReason
                  ? messages.videoPlayer.sessionRevokedMessage
                  : tamperWarning
                    ? messages.videoPlayer.tamperMessage
                    : messages.videoPlayer.focusLostMessage}
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                {sessionTerminatedReason ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void loadActiveDevices()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-gold-cta px-4 text-xs font-semibold text-gold-cta transition-colors hover:bg-gold-cta hover:text-ink-onGold"
                    >
                      <Laptop className="h-3.5 w-3.5" />
                      <span>{messages.videoPlayer.manageDevicesButton}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void initializeSession()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold transition-colors hover:bg-gold-hover"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>{messages.common.retry}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setFocusLostWarning(false);
                      setTamperWarning(false);
                      void togglePlay();
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold transition-colors hover:bg-gold-hover"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>{messages.videoPlayer.resumeButton}</span>
                  </button>
                )}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Error Overlay (session creation failed or unsupported browser without MSE) */}
        <AnimatePresence>
          {!loading && !sessionTerminatedReason && Boolean(error) ? (
            <motion.div
              key="error-overlay"
              initial={overlayMotion.initial}
              animate={overlayMotion.animate}
              exit={overlayMotion.exit}
              transition={overlayMotion.transition}
              className="absolute inset-0 z-30 flex items-center justify-center bg-black/95 p-6"
            >
              <div className="w-full max-w-md space-y-3">
                <ProblemAlert error={error} onRetry={() => void initializeSession()} />
                <button
                  type="button"
                  onClick={() => void loadActiveDevices()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-line-dark px-4 text-xs font-semibold text-white transition-colors hover:border-gold-cta"
                >
                  <Laptop className="h-3.5 w-3.5 text-copper-amber" />
                  <span>{messages.videoPlayer.manageDevicesButton}</span>
                </button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Fully Custom Controls Bar (no download button, no PiP) */}
        {canShowControls ? (
          <motion.div
            initial={bottomBarMotion.initial}
            animate={bottomBarMotion.animate}
            transition={bottomBarMotion.transition}
            onMouseEnter={() => setControlsHovered(true)}
            onMouseLeave={() => setControlsHovered(false)}
            className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/80 to-transparent px-3 pb-3 pt-10 sm:px-4 ${
              controlsVisible ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
          >
            {/* Interactive Buffered Scrub Timeline with Floating Hover Timestamp */}
            <div
              ref={timelineRef}
              dir="ltr"
              onPointerMove={handleTimelinePointerMove}
              onPointerLeave={() => setHoverSeek(null)}
              onPointerDown={() => setIsScrubbing(true)}
              onPointerUp={() => setIsScrubbing(false)}
              onPointerCancel={() => setIsScrubbing(false)}
              className="group/timeline relative flex h-5 w-full cursor-pointer items-center"
            >
              {/* Floating hover timestamp preview */}
              {hoverSeek && duration > 0 ? (
                <div
                  aria-hidden="true"
                  style={{ left: `${Math.max(6, Math.min(94, hoverSeek.percent))}%` }}
                  className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded border border-gold-cta/35 bg-black/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-gold-cta shadow-lg backdrop-blur-sm tabular-nums"
                >
                  {formatVideoClock(hoverSeek.time)}
                </div>
              ) : null}

              {/* Base Track */}
              <div className="relative h-1 w-full overflow-visible rounded-full bg-white/20 transition-[height] duration-150 group-hover/timeline:h-1.5">
                {/* Buffered Track */}
                <div
                  style={{ width: `${bufferedPercent}%` }}
                  className="absolute inset-y-0 left-0 rounded-full bg-white/30 transition-[width] duration-200"
                />
                {/* Hover Ghost Preview */}
                {hoverSeek ? (
                  <div
                    style={{ width: `${hoverSeek.percent}%` }}
                    className="absolute inset-y-0 left-0 rounded-full bg-copper-amber/35"
                  />
                ) : null}
                {/* Played Gold -> Amber Gradient Track */}
                <div
                  style={{ width: `${progressPct}%` }}
                  className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#FF9A2E] to-[#F5C400] shadow-[0_0_10px_rgba(245,196,0,0.45)]"
                />
                {/* Thumb */}
                <span
                  style={{ left: `${progressPct}%` }}
                  className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full border-2 border-black bg-[#F5C400] shadow-[0_0_12px_rgba(245,196,0,0.75)] transition-transform duration-150 group-hover/timeline:scale-100 group-focus-within/timeline:scale-100"
                />
              </div>

              <input
                type="range"
                min={0}
                max={Math.max(duration, 1)}
                step={0.5}
                value={Math.min(currentTime, Math.max(duration, 1))}
                onChange={handleSeek}
                aria-label={messages.videoPlayer.seekLabel}
                dir="ltr"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </div>

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-white">
              <div className="flex items-center gap-1.5 sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => void togglePlay()}
                  aria-label={isPlaying ? messages.videoPlayer.pauseLabel : messages.videoPlayer.playLabel}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-gold-cta text-ink-onGold shadow-[0_0_18px_rgba(245,196,0,0.28)] transition-all hover:scale-105 hover:bg-gold-hover active:scale-95"
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 translate-x-[1px] fill-current" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => seekBy(-10)}
                  aria-label={messages.videoPlayer.skipBackLabel}
                  title={messages.videoPlayer.skipBackLabel}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/10 hover:text-gold-cta"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => seekBy(10)}
                  aria-label={messages.videoPlayer.skipForwardLabel}
                  title={messages.videoPlayer.skipForwardLabel}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/10 hover:text-gold-cta"
                >
                  <RotateCw className="h-4 w-4" />
                </button>

                {/* Volume Control with Custom Copper-Gold Fill Bar */}
                <div className="group/vol flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={messages.videoPlayer.muteLabel}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/10 hover:text-gold-cta"
                  >
                    {effectiveVolume === 0 ? (
                      <VolumeX className="h-4 w-4" />
                    ) : effectiveVolume < 0.5 ? (
                      <Volume1 className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <div
                    dir="ltr"
                    className="relative hidden h-5 w-0 items-center overflow-hidden opacity-0 transition-all duration-200 group-hover/vol:w-20 group-hover/vol:opacity-100 group-focus-within/vol:w-20 group-focus-within/vol:opacity-100 sm:flex"
                  >
                    <div className="relative h-1 w-full rounded-full bg-white/25">
                      <div
                        style={{ width: `${effectiveVolume * 100}%` }}
                        className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#FF9A2E] to-[#F5C400]"
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={effectiveVolume}
                      onChange={handleVolumeChange}
                      aria-label={messages.videoPlayer.volumeLabel}
                      dir="ltr"
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                  </div>
                </div>

                <span dir="ltr" className="ms-1 font-mono text-[11px] text-white/85 tabular-nums sm:text-xs">
                  {formatVideoClock(currentTime)}{' '}
                  <span className="text-white/40">/</span>{' '}
                  <span className="text-white/65">{formatVideoClock(duration)}</span>
                </span>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                {/* Custom Quality Popover Menu */}
                {qualities.length > 0 ? (
                  <div ref={qualityMenuRef} className="relative">
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={qualityMenuOpen}
                      aria-label={messages.videoPlayer.qualityLabel}
                      onClick={() => setQualityMenuOpen((v) => !v)}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                        qualityMenuOpen
                          ? 'border-gold-cta bg-gold-cta/15 text-gold-cta'
                          : 'border-white/20 bg-black/55 text-white/90 hover:border-gold-cta/60 hover:text-gold-cta'
                      }`}
                      dir="ltr"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{activeQualityLabel}</span>
                    </button>

                    <AnimatePresence>
                      {qualityMenuOpen ? (
                        <motion.div
                          key="quality-menu"
                          role="menu"
                          initial={popoverMotion.initial}
                          animate={popoverMotion.animate}
                          exit={popoverMotion.exit}
                          transition={popoverMotion.transition}
                          dir="ltr"
                          className="absolute bottom-10 end-0 z-30 min-w-[140px] overflow-hidden rounded-xl border border-white/15 bg-[#0A0A0A]/95 p-1.5 shadow-2xl backdrop-blur-md"
                        >
                          <button
                            type="button"
                            role="menuitemradio"
                            aria-checked={selectedQuality === -1}
                            onClick={() => handleQualityChange(-1)}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                              selectedQuality === -1
                                ? 'bg-gold-cta/15 font-bold text-gold-cta'
                                : 'text-white/85 hover:bg-white/10'
                            }`}
                          >
                            <span>{messages.videoPlayer.qualityAuto}</span>
                            {selectedQuality === -1 ? <Check className="h-3.5 w-3.5" /> : null}
                          </button>
                          {qualities.map((q) => {
                            const active = selectedQuality === q.index;
                            return (
                              <button
                                key={q.index}
                                type="button"
                                role="menuitemradio"
                                aria-checked={active}
                                onClick={() => handleQualityChange(q.index)}
                                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left font-mono text-xs transition-colors ${
                                  active
                                    ? 'bg-gold-cta/15 font-bold text-gold-cta'
                                    : 'text-white/85 hover:bg-white/10'
                                }`}
                              >
                                <span>{q.label}</span>
                                {active ? <Check className="h-3.5 w-3.5" /> : null}
                              </button>
                            );
                          })}
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={() => void loadActiveDevices()}
                  aria-label={messages.videoPlayer.manageDevicesButton}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/20 bg-black/55 px-2.5 text-[11px] font-medium text-white/90 transition-colors hover:border-gold-cta/60 hover:text-gold-cta"
                >
                  <Laptop className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{messages.videoPlayer.devicesShort}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label={messages.videoPlayer.fullscreenLabel}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-black/55 text-white transition-colors hover:border-gold-cta/60 hover:text-gold-cta"
                >
                  {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </motion.div>
        ) : null}
      </motion.div>

      {/* Active Devices Manager Drawer/Panel */}
      <AnimatePresence>
        {devicesOpen ? (
          <motion.div
            key="devices-drawer"
            initial={drawerMotion.initial}
            animate={drawerMotion.animate}
            exit={drawerMotion.exit}
            transition={drawerMotion.transition}
            className="rounded-card border border-line-dark bg-[#0e0e0e] p-5 space-y-4 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.8)]"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-white">
                  {messages.videoPlayer.activeDevicesTitle}
                </h4>
                <p className="text-xs text-ink-secondary">
                  {messages.videoPlayer.activeDevicesSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDevicesOpen(false)}
                className="text-xs font-semibold text-copper-amber transition-colors hover:text-gold-cta"
              >
                {messages.common.close}
              </button>
            </div>

            <ProblemAlert error={devicesError} />

            {devicesLoading ? (
              <div className="h-16 animate-pulse rounded-lg bg-surface-card" />
            ) : activeDevices.length === 0 ? (
              <p className="text-xs text-ink-muted">{messages.videoPlayer.noActiveDevices}</p>
            ) : (
              <ul className="space-y-2">
                {activeDevices.map((dev) => {
                  const isCurrent = dev.id === activeSessionRef.current?.sessionId;
                  return (
                    <li
                      key={dev.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line-dark bg-black px-3.5 py-2.5 text-xs transition-colors hover:border-copper-glow/40"
                    >
                      <div className="space-y-0.5">
                        <p className="font-semibold text-white">
                          {dev.platform}{' '}
                          {isCurrent ? (
                            <span className="ms-1 text-[10px] text-gold-cta">
                              ({messages.videoPlayer.currentDeviceLabel})
                            </span>
                          ) : null}
                        </p>
                        <p dir="ltr" className="font-mono text-[11px] text-ink-muted">
                          {new Date(dev.lastHeartbeatAt).toLocaleString()}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleKickDevice(dev.id)}
                        className="inline-flex h-8 items-center gap-1 rounded border border-copper-glow/60 px-3 text-[11px] font-semibold text-copper-amber transition-colors hover:bg-copper-deep/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{messages.videoPlayer.revokeDeviceButton}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
