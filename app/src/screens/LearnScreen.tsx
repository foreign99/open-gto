import type { Situation } from '@schema/preflop.types';
import { PreflopScreen } from '../components/PreflopScreen';

const OPEN_ONLY: readonly Situation[] = ['open'];

/** Stub. Task B11 replaces this with the opening charts screen. Fixed to cash, 6-max, 100bb. */
export function LearnScreen() {
  return <PreflopScreen gameType="cash" format="6max" mttStackBb={40} situations={OPEN_ONLY} />;
}
