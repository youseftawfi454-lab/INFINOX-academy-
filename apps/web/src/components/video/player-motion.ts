export const PLAYER_EASE: readonly [number, number, number, number] = [0.16, 1, 0.3, 1];
export const PLAYER_EXIT_EASE: readonly [number, number, number, number] = [0.4, 0, 1, 1];

export const PLAYER_FRAME_DURATION = 0.38;
export const PLAYER_OVERLAY_DURATION = 0.24;
export const PLAYER_CONTROLS_DURATION = 0.22;
export const PLAYER_POPOVER_DURATION = 0.18;
export const PLAYER_CENTER_CUE_DURATION = 0.42;
export const PLAYER_AUTO_HIDE_MS = 2800;

export interface PlayerFrameEntrancePreset {
  initial: { opacity: number; y: number; scale: number } | false;
  animate: { opacity: number; y: number; scale: number };
  transition: { duration: number; ease?: readonly [number, number, number, number] };
}

export interface PlayerOverlayMotionPreset {
  initial: { opacity: number; scale: number } | false;
  animate: { opacity: number; scale: number };
  exit: {
    opacity: number;
    scale: number;
    transition: { duration: number; ease?: readonly [number, number, number, number] };
  };
  transition: { duration: number; ease?: readonly [number, number, number, number] };
}

export interface PlayerControlsBarMotionPreset {
  initial: false;
  animate: { opacity: number; y: number };
  transition: { duration: number; ease?: readonly [number, number, number, number] };
}

export interface PlayerPopoverMotionPreset {
  initial: { opacity: number; y: number; scale: number } | false;
  animate: { opacity: number; y: number; scale: number };
  exit: {
    opacity: number;
    y: number;
    scale: number;
    transition: { duration: number; ease?: readonly [number, number, number, number] };
  };
  transition: { duration: number; ease?: readonly [number, number, number, number] };
}

export interface PlayerCenterCueMotionPreset {
  initial: { opacity: number; scale: number } | false;
  animate: { opacity: number; scale: number };
  exit: {
    opacity: number;
    scale: number;
    transition: { duration: number; ease?: readonly [number, number, number, number] };
  };
  transition: { duration: number; ease?: readonly [number, number, number, number] };
}

export interface PlayerDrawerMotionPreset {
  initial: { opacity: number; y: number } | false;
  animate: { opacity: number; y: number };
  exit: {
    opacity: number;
    y: number;
    transition: { duration: number; ease?: readonly [number, number, number, number] };
  };
  transition: { duration: number; ease?: readonly [number, number, number, number] };
}

export function getPlayerFrameEntranceProps(reducedMotion = false): PlayerFrameEntrancePreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: { duration: 0 },
    };
  }
  return {
    initial: { opacity: 0, y: 10, scale: 0.99 },
    animate: { opacity: 1, y: 0, scale: 1 },
    transition: { duration: PLAYER_FRAME_DURATION, ease: PLAYER_EASE },
  };
}

export function getPlayerOverlayMotionProps(reducedMotion = false): PlayerOverlayMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, scale: 1 },
      exit: { opacity: 0, scale: 1, transition: { duration: 0 } },
      transition: { duration: 0 },
    };
  }
  return {
    initial: { opacity: 0, scale: 0.985 },
    animate: { opacity: 1, scale: 1 },
    exit: {
      opacity: 0,
      scale: 0.99,
      transition: { duration: 0.16, ease: PLAYER_EXIT_EASE },
    },
    transition: { duration: PLAYER_OVERLAY_DURATION, ease: PLAYER_EASE },
  };
}

export function getPlayerControlsBarMotionProps(
  visible: boolean,
  position: 'top' | 'bottom' = 'bottom',
  reducedMotion = false,
): PlayerControlsBarMotionPreset {
  const hiddenOffset = position === 'top' ? -8 : 8;
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: visible ? 1 : 0, y: 0 },
      transition: { duration: 0 },
    };
  }
  return {
    initial: false,
    animate: {
      opacity: visible ? 1 : 0,
      y: visible ? 0 : hiddenOffset,
    },
    transition: {
      duration: PLAYER_CONTROLS_DURATION,
      ease: visible ? PLAYER_EASE : PLAYER_EXIT_EASE,
    },
  };
}

export function getPlayerPopoverMotionProps(reducedMotion = false): PlayerPopoverMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 0, y: 0, scale: 1, transition: { duration: 0 } },
      transition: { duration: 0 },
    };
  }
  return {
    initial: { opacity: 0, y: 8, scale: 0.96 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: {
      opacity: 0,
      y: 6,
      scale: 0.97,
      transition: { duration: 0.13, ease: PLAYER_EXIT_EASE },
    },
    transition: { duration: PLAYER_POPOVER_DURATION, ease: PLAYER_EASE },
  };
}

export function getPlayerCenterCueMotionProps(reducedMotion = false): PlayerCenterCueMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, scale: 1 },
      exit: { opacity: 0, scale: 1, transition: { duration: 0 } },
      transition: { duration: 0 },
    };
  }
  return {
    initial: { opacity: 0, scale: 0.78 },
    animate: { opacity: 1, scale: 1 },
    exit: {
      opacity: 0,
      scale: 1.18,
      transition: { duration: PLAYER_CENTER_CUE_DURATION, ease: PLAYER_EXIT_EASE },
    },
    transition: { duration: 0.18, ease: PLAYER_EASE },
  };
}

export function getPlayerDrawerMotionProps(reducedMotion = false): PlayerDrawerMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, y: 0, transition: { duration: 0 } },
      transition: { duration: 0 },
    };
  }
  return {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    exit: {
      opacity: 0,
      y: 6,
      transition: { duration: 0.16, ease: PLAYER_EXIT_EASE },
    },
    transition: { duration: PLAYER_OVERLAY_DURATION, ease: PLAYER_EASE },
  };
}

export function formatVideoClock(seconds: number): string {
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

export function getProgressPercent(current: number, duration: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(duration) || duration <= 0) return 0;
  return Math.max(0, Math.min(100, (current / duration) * 100));
}

export function clampSeekTime(targetSeconds: number, durationSeconds: number): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0;
  if (!Number.isFinite(targetSeconds)) return 0;
  return Math.max(0, Math.min(durationSeconds, targetSeconds));
}

export function getBufferedPercentFromRanges(
  bufferedRanges: Array<{ start: number; end: number }>,
  currentTime: number,
  duration: number,
): number {
  if (!Number.isFinite(duration) || duration <= 0 || bufferedRanges.length === 0) return 0;
  let maxEnd = 0;
  for (const range of bufferedRanges) {
    if (!Number.isFinite(range.start) || !Number.isFinite(range.end)) continue;
    if (range.start <= currentTime + 1 && range.end > maxEnd) {
      maxEnd = range.end;
    }
  }
  if (maxEnd === 0) {
    const last = bufferedRanges[bufferedRanges.length - 1];
    maxEnd = last && Number.isFinite(last.end) ? last.end : 0;
  }
  return getProgressPercent(maxEnd, duration);
}
