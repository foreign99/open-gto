import { useEffect, useRef, useState } from 'react';
import { useMediaQuery } from './useMediaQuery';

const DURATION_MS = 600;

/**
 * A number that counts from its last value to `target` with an ease-out, for a headline
 * figure. Counts up from 0 on first show. Jumps straight to `target` when the visitor asks
 * for less motion.
 */
export function useCountUp(target: number): number {
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [shown, setShown] = useState(0);
  const current = useRef(0);

  useEffect(() => {
    if (reduceMotion) return;
    const from = current.current;
    const startedAt = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / DURATION_MS);
      const eased = 1 - (1 - progress) ** 3;
      current.current = from + (target - from) * eased;
      setShown(current.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, reduceMotion]);

  return reduceMotion ? target : shown;
}
