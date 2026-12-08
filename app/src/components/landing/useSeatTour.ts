import { useEffect, useState, type FocusEvent, type RefObject } from 'react';

/** How long each seat's chart stays up before the next seat is picked. */
export const TOUR_STEP_MS = 2800;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/** The seat after `seat` in order of action, back to the first after the last. */
export function nextTourSeat<S>(seats: readonly S[], seat: S): S {
  const at = seats.indexOf(seat);
  return seats[(at + 1) % seats.length];
}

/** Handlers for the part of the board where a pointer or focus makes the tour wait. */
export interface TourHoldProps {
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onFocus: () => void;
  onBlur: (event: FocusEvent<HTMLElement>) => void;
}

export interface SeatTour {
  /** True while the board picks the seats in turn on its own. */
  isOn: boolean;
  setOn: (on: boolean) => void;
  holdProps: TourHoldProps;
}

function useIsOnScreen(target: RefObject<HTMLElement | null>): boolean {
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const element = target.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), {
      threshold: 0.3,
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [target]);
  return onScreen;
}

function useIsPageShown(): boolean {
  const [shown, setShown] = useState(() => document.visibilityState === 'visible');
  useEffect(() => {
    const update = () => setShown(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return shown;
}

/**
 * Steps the landing board through the seats, one every few seconds, so a visitor sees the
 * chart change without touching anything. It starts on its own unless the visitor asks for
 * less motion, waits while a pointer or focus is in `holdProps`' area, the board is off
 * screen or the tab is hidden, and is turned off for good by `setOn(false)`.
 */
export function useSeatTour<S>(
  board: RefObject<HTMLElement | null>,
  seats: readonly S[],
  seat: S,
  pick: (seat: S) => void,
): SeatTour {
  const [isOn, setOn] = useState(() => !window.matchMedia(REDUCED_MOTION).matches);
  const [pointerIn, setPointerIn] = useState(false);
  const [focusIn, setFocusIn] = useState(false);
  const onScreen = useIsOnScreen(board);
  const pageShown = useIsPageShown();
  const isRunning = isOn && onScreen && pageShown && !pointerIn && !focusIn;

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setTimeout(() => pick(nextTourSeat(seats, seat)), TOUR_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [isRunning, seats, seat, pick]);

  const holdProps: TourHoldProps = {
    onPointerEnter: () => setPointerIn(true),
    onPointerLeave: () => setPointerIn(false),
    onFocus: () => setFocusIn(true),
    onBlur: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusIn(false);
    },
  };

  return { isOn, setOn, holdProps };
}
