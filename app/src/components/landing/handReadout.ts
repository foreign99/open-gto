import type { OpenState } from '../../lib/charts';

/** The words for a hand and how it is played, e.g. "A♠K♠ suited: always raise". */
export function describeHandReadout(hand: string, raisePct: number, state: OpenState): string {
  return `${handName(hand)}: ${actionPhrase(raisePct, state)}`;
}

function handName(hand: string): string {
  if (hand.length === 2) return `${hand} pair`;
  const [high, low, kind] = hand;
  if (kind === 's') return `${high}♠${low}♠ suited`;
  return `${high}${low} offsuit`;
}

function actionPhrase(raisePct: number, state: OpenState): string {
  if (state === 'always') return 'always raise';
  if (state === 'never') return 'fold';
  return `sometimes raise (about ${Math.round(raisePct)}%)`;
}

