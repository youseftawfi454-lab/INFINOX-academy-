'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Laptop,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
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

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const watermarkRef = useRef<HTMLDivElement | null>(null);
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

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.9);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [qualities, setQualities] = useState<HlsQualityLevel[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<number>(-1);

  const [devicesOpen, setDevicesOpen] = useState(false);
  const [activeDevices, setActiveDevices] = useState<ActiveVideoSessionItem[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [devicesError, setDevicesError] = useState<unknown>(null);

  const deviceFingerprintRef = useRef<string>('');
  if (!deviceFingerprintRef.current && typeof window !== 'undefined') {
    deviceFingerprintRef.current = getOrCreateDeviceFingerprint();
  }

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

  // Intercept save/inspect shortcuts within the player scope.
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
    }
  };

  const togglePlay = async () => {
    const video = videoRef.current;
    if (!video || !session || sessionTerminatedReason) return;
    setFocusLostWarning(false);
    setTamperWarning(false);
    try {
      if (video.paused) {
        await video.play();
        setIsPlaying(true);
      } else {
        video.pause();
        setIsPlaying(false);
      }
    } catch {
      setIsPlaying(false);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video) return;
    const next = Number(e.target.value);
    video.currentTime = next;
    setCurrentTime(next);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    const next = Number(e.target.value);
    setVolume(next);
    setIsMuted(next === 0);
    if (video) {
      video.volume = next;
      video.muted = next === 0;
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    const next = !isMuted;
    setIsMuted(next);
    if (video) video.muted = next;
  };

  const handleQualityChange = (levelIndex: number) => {
    setSelectedQuality(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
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

  return (
    <div className="space-y-4">
      <div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onContextMenu={(e) => e.preventDefault()}
        className="relative aspect-video w-full overflow-hidden rounded-card border border-line-dark bg-black select-none outline-none focus-visible:ring-2 focus-visible:ring-gold-cta"
      >
        {/* Encrypted HLS/MSE media element — zero static src, zero download, zero PiP */}
        <video
          ref={videoRef}
          playsInline
          controlsList="nodownload noremoteplayback noplaybackrate"
          disablePictureInPicture
          disableRemotePlayback
          onContextMenu={(e) => e.preventDefault()}
          onTimeUpdate={(e) => {
            const current = e.currentTarget.currentTime;
            setCurrentTime(current);
            if (Math.floor(current) % 10 === 0 && duration > 0) {
              onProgressTick?.(current, duration);
            }
          }}
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
              setDuration(e.currentTarget.duration);
            }
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            if (duration > 0) onProgressTick?.(duration, duration);
          }}
          className={`h-full w-full bg-black object-contain transition-[filter] duration-200 ${
            focusLostWarning || tamperWarning || sessionTerminatedReason ? 'blur-xl' : ''
          }`}
        />

        {/* Security Watermark Overlay — monitored by MutationObserver */}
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
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-4 py-3 text-[11px] text-white/90">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-gold-cta" aria-hidden="true" />
            <span className="truncate max-w-[260px] sm:max-w-md font-medium">{title}</span>
          </div>
          {session ? (
            <span className="text-[10px] font-medium text-copper-amber">
              {locale === 'ar' ? 'عرض محمي' : 'Protected'}
            </span>
          ) : null}
        </div>

        {/* Loading Overlay */}
        {loading ? (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/95 text-center p-6">
            <Loader2 className="h-9 w-9 animate-spin text-gold-cta" aria-hidden="true" />
            <p className="text-sm font-medium text-white">{messages.videoPlayer.initializing}</p>
            <p className="text-xs text-ink-secondary">{messages.videoPlayer.protectedHint}</p>
          </div>
        ) : null}

        {/* Focus Lost / Tamper / Terminated Security Shield */}
        {!loading && (focusLostWarning || tamperWarning || sessionTerminatedReason) ? (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/85 p-6 text-center">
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
                    className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-gold-cta px-4 text-xs font-semibold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold"
                  >
                    <Laptop className="h-3.5 w-3.5" />
                    <span>{messages.videoPlayer.manageDevicesButton}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void initializeSession()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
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
                  className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{messages.videoPlayer.resumeButton}</span>
                </button>
              )}
            </div>
          </div>
        ) : null}

        {/* Error Overlay (session creation failed or unsupported browser without MSE) */}
        {!loading && !sessionTerminatedReason && Boolean(error) ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/95 p-6">
            <div className="w-full max-w-md space-y-3">
              <ProblemAlert error={error} onRetry={() => void initializeSession()} />
              <button
                type="button"
                onClick={() => void loadActiveDevices()}
                className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-line-dark px-4 text-xs font-semibold text-white hover:border-gold-cta"
              >
                <Laptop className="h-3.5 w-3.5 text-copper-amber" />
                <span>{messages.videoPlayer.manageDevicesButton}</span>
              </button>
            </div>
          </div>
        ) : null}

        {/* Fully Custom Controls Bar (no download button, no PiP) */}
        {session && !loading && !error && !sessionTerminatedReason ? (
          <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-4 pb-3 pt-8">
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={Math.max(duration, 1)}
                step={1}
                value={Math.min(currentTime, Math.max(duration, 1))}
                onChange={handleSeek}
                aria-label={messages.videoPlayer.seekLabel}
                dir="ltr"
                className="h-1.5 w-full cursor-pointer accent-[#F5C400]"
              />
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-white">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void togglePlay()}
                  aria-label={isPlaying ? messages.videoPlayer.pauseLabel : messages.videoPlayer.playLabel}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-gold-cta text-ink-onGold transition-colors hover:bg-gold-hover"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={messages.videoPlayer.muteLabel}
                    className="inline-flex h-8 w-8 items-center justify-center rounded text-white/85 hover:text-gold-cta"
                  >
                    {isMuted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={handleVolumeChange}
                    aria-label={messages.videoPlayer.volumeLabel}
                    dir="ltr"
                    className="hidden h-1 w-20 cursor-pointer accent-[#FF9A2E] sm:block"
                  />
                </div>

                <span dir="ltr" className="font-mono text-xs text-white/85 tabular-nums">
                  {formatClock(currentTime)} / {formatClock(duration)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {qualities.length > 0 ? (
                  <select
                    aria-label={messages.videoPlayer.qualityLabel}
                    value={selectedQuality}
                    onChange={(e) => handleQualityChange(Number(e.target.value))}
                    className="h-8 rounded border border-white/20 bg-black/90 px-2 text-xs text-white focus:border-gold-cta focus:outline-none"
                    dir="ltr"
                  >
                    <option value={-1}>Auto</option>
                    {qualities.map((q) => (
                      <option key={q.index} value={q.index}>
                        {q.label}
                      </option>
                    ))}
                  </select>
                ) : null}

                <button
                  type="button"
                  onClick={() => void loadActiveDevices()}
                  aria-label={messages.videoPlayer.manageDevicesButton}
                  className="inline-flex h-8 items-center gap-1 rounded border border-white/20 px-2.5 text-[11px] text-white/90 hover:border-gold-cta hover:text-gold-cta"
                >
                  <Laptop className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{messages.videoPlayer.devicesShort}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label={messages.videoPlayer.fullscreenLabel}
                  className="inline-flex h-8 w-8 items-center justify-center rounded border border-white/20 text-white hover:border-gold-cta hover:text-gold-cta"
                >
                  {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Active Devices Manager Drawer/Panel */}
      {devicesOpen ? (
        <div className="rounded-card border border-line-dark bg-[#0e0e0e] p-5 space-y-4">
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
              className="text-xs font-semibold text-copper-amber hover:text-gold-cta"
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
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line-dark bg-black px-3.5 py-2.5 text-xs"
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
                      className="inline-flex h-8 items-center gap-1 rounded border border-copper-glow/60 px-3 text-[11px] font-semibold text-copper-amber hover:bg-copper-deep/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{messages.videoPlayer.revokeDeviceButton}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
