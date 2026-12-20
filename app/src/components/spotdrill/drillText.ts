import { formatEv } from '../../lib/ev-view';
import type { DrillSpot, SpotAction, SpotHand, SpotOption } from '../../lib/drill-spot';
import type { Verdict } from '../../lib/drill-spot-play';
import { formatShare } from '../../lib/vs-raise-labels';

export const MINE_LINE = 'The chart fills in as you answer. The outlined hand is the one on the table.';

/** "AJs (suited)", "77 (pair)", "T9o (offsuit)". */
export function handWithKind(hand: string): string {
  if (hand.length === 2) return `${hand} (pair)`;
  return `${hand} (${hand.endsWith('s') ? 'suited' : 'offsuit'})`;
}

export function optionName(spot: DrillSpot, action: SpotAction): string {
  return spot.options.find((option) => option.action === action)?.name ?? action;
}

const lower = (text: string) => text.toLowerCase();

/** The line under the verdict: what the miss cost, or what each action is worth. */
export function whyLine(spot: DrillSpot, hand: SpotHand, verdict: Verdict): string {
  const name = (action: SpotAction) => lower(optionName(spot, action));
  const { ev } = hand;
  if (!ev) return `The solver plays ${name(verdict.mostPlayed)} ${Math.round(hand.shares[verdict.mostPlayed] ?? 0)}% of the time with this hand.`;
  if (!verdict.keepsStreak && verdict.costBb !== null && verdict.bestValueAction) {
    const cost = verdict.costBb < 0.005 ? 'under 0.01bb' : `about ${verdict.costBb.toFixed(2)}bb`;
    return `${optionName(spot, verdict.chosen)} gives up ${cost} compared with ${name(verdict.bestValueAction)}.`;
  }
  if (hand.close) return `This one is close. The top two actions are within ${spot.closeThresholdBb}bb of each other.`;
  const values = spot.options
    .filter((option) => option.action !== 'fold' && ev[option.action] !== undefined)
    .map((option) => `${lower(option.name)} ${formatEv(ev[option.action] ?? 0, 2)}`);
  return values.length > 0 ? `Compared with folding: ${values.join(', ')}.` : '';
}

export function valueText(option: SpotOption, hand: SpotHand): string | null {
  if (!hand.ev) return null;
  if (option.action === 'fold') return 'Baseline, 0bb';
  const value = hand.ev[option.action];
  return value === undefined ? null : `${formatEv(value, 2)} vs folding`;
}

export function tagText(option: SpotOption, verdict: Verdict): string {
  const picked = verdict.chosen === option.action;
  const top = verdict.mostPlayed === option.action;
  if (picked && top) return 'Your pick, most played';
  return picked ? 'Your pick' : top ? 'Most played' : '';
}

/** What a hand reads as in the detail line: "AKs: fold 0%, call 100% (+0.85bb), three-bet 0% (-0.74bb)". Null when the hand is not in the chart. */
export function handDetailText(spot: DrillSpot, hand: string): string {
  const own = spot.hands[hand];
  if (!own) return `${hand}: not in your range here.`;
  const parts = spot.options.map((option) => {
    const share = formatShare(own.shares[option.action] ?? 0);
    const value = own.ev?.[option.action];
    const worth = option.action === 'fold' || value === undefined ? '' : ` (${formatEv(value, 2)})`;
    return `${option.name.toLowerCase()} ${share}${worth}`;
  });
  return `${hand}: ${parts.join(', ')}`;
}

