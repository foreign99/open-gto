import { useEffect, useRef, useState } from 'react';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/** Ease out: fast at first, settling at the end. */
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * A number that counts from its last value to `target` over `durationMs`, for a headline
 * figure. It jumps straight to the target for people who ask for less motion.
 */
export function useCountUp(target: number, durationMs = 650): number {
  const [shown, setShown] = useState(0);
  const current = useRef(0);

  useEffect(() => {
    const from = current.current;
    const duration = window.matchMedia(REDUCED_MOTION).matches ? 0 : durationMs;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
      current.current = from + (target - from) * easeOut(progress);
      setShown(current.current);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);

  return shown;
}
