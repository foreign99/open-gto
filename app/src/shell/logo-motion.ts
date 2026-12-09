/**
 * The rules of the motion logo, apart from the page. Nothing here touches the document, so the
 * unit tests can drive it with fake timers.
 */

/** How long a real pointer has to rest on the logo before the run replays. */
export const HOVER_DWELL_MS = 120;
/** The run is 1.7 s long (see logo-motion.css). If the browser never reports its end, stop here. */
export const RUN_LIMIT_MS = 2400;
/** sessionStorage key that remembers the page-open run has played in this browser session. */
export const INTRO_SEEN_KEY = 'gtoLibreLogoIntro';

export interface IntroInput {
  reducedMotion: boolean;
  alreadySeen: boolean;
  onLanding: boolean;
}

/** The page-open run: landing page only, once per session, never under reduced motion. */
export function shouldPlayIntro({ reducedMotion, alreadySeen, onLanding }: IntroInput): boolean {
  return onLanding && !alreadySeen && !reducedMotion;
}

export interface HoverGateOptions {
  /** True when a hover run may start now: a real hover pointer and no reduced motion. */
  canHover: () => boolean;
  /** Starts a run. The caller calls end() when the run is over. */
  run: () => void;
  dwellMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

export interface HoverGate {
  enter: (pointerType: string) => void;
  leave: (pointerType: string) => void;
  /** Marks a run as started some other way (the page-open run), so hover cannot stack on it. */
  begin: () => void;
  end: () => void;
  /** Drops a pending dwell timer. */
  dispose: () => void;
}

/**
 * Hover replay. A touch pointer never counts. The pointer must rest for the dwell time, so one
 * crossing the logo does nothing. A run in progress is never restarted, and after a run the
 * pointer has to leave and come back before the next one.
 */
export function createHoverGate(options: HoverGateOptions): HoverGate {
  const dwell = options.dwellMs ?? HOVER_DWELL_MS;
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
  let timer: unknown = null;
  let inside = false;
  let armed = true;
  let running = false;

  const cancel = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };

  const start = () => {
    timer = null;
    if (running || !armed || !inside || !options.canHover()) return;
    running = true;
    armed = false;
    options.run();
  };

  return {
    enter(pointerType) {
      if (pointerType === 'touch') return;
      inside = true;
      if (running || !armed || !options.canHover()) return;
      cancel();
      timer = setTimer(start, dwell);
    },
    leave(pointerType) {
      if (pointerType === 'touch') return;
      inside = false;
      cancel();
      if (!running) armed = true;
    },
    begin() {
      running = true;
      armed = false;
    },
    end() {
      running = false;
      armed = !inside;
    },
    dispose: cancel,
  };
}
