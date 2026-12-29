export const MODAL_EASE: readonly [number, number, number, number] = [0.16, 1, 0.3, 1];
export const MODAL_EXIT_EASE: readonly [number, number, number, number] = [0.4, 0, 1, 1];
export const MODAL_BACKDROP_DURATION = 0.2;
export const MODAL_PANEL_DURATION = 0.22;
export const MODAL_PANEL_EXIT_DURATION = 0.16;

export interface ModalBackdropMotionPreset {
  initial: { opacity: number } | false;
  animate: { opacity: number };
  exit: { opacity: number; transition?: { duration: number; ease?: readonly [number, number, number, number] } };
  transition: { duration: number; ease?: readonly [number, number, number, number] };
}

export interface ModalPanelMotionPreset {
  initial: { opacity: number; scale: number; y: number } | false;
  animate: { opacity: number; scale: number; y: number };
  exit: {
    opacity: number;
    scale: number;
    y: number;
    transition?: { duration: number; ease?: readonly [number, number, number, number] };
  };
  transition: { duration: number; ease?: readonly [number, number, number, number] };
}

export function getModalBackdropMotionProps(
  reducedMotion = false,
): ModalBackdropMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1 },
      exit: { opacity: 0, transition: { duration: 0 } },
      transition: { duration: 0 },
    };
  }

  return {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: {
      opacity: 0,
      transition: { duration: MODAL_PANEL_EXIT_DURATION, ease: MODAL_EXIT_EASE },
    },
    transition: { duration: MODAL_BACKDROP_DURATION, ease: MODAL_EASE },
  };
}

export function getModalPanelMotionProps(
  reducedMotion = false,
): ModalPanelMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, scale: 1, y: 0 },
      exit: { opacity: 0, scale: 1, y: 0, transition: { duration: 0 } },
      transition: { duration: 0 },
    };
  }

  return {
    initial: { opacity: 0, scale: 0.96, y: 12 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: {
      opacity: 0,
      scale: 0.97,
      y: 8,
      transition: { duration: MODAL_PANEL_EXIT_DURATION, ease: MODAL_EXIT_EASE },
    },
    transition: { duration: MODAL_PANEL_DURATION, ease: MODAL_EASE },
  };
}
