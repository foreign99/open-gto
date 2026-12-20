/**
 * Every piece of text the facing-a-raise charts put on screen that is not in the data: chart
 * titles, one-line descriptions, practice questions, action names and legend lines. One place,
 * so the copy rule (plain words, no dashes as punctuation) is checked once, in its tests.
 */
import type { Seat } from '@schema/preflop.types';
import {
  VS_RAISE_CLOSE_THRESHOLD_BB,
  type VsRaiseAction,
  type VsRaiseChart,
  type VsRaiseSituation,
} from '@schema/vs-raise.types';
import { seatPhrase, spellOutBigBlinds } from './preflop';

/** The note shown with every facing-a-raise chart while the solve behind them is being checked. */
export const IN_REVIEW_NOTE = 'In review. These charts are from a solve that is still being checked, and some hands will change.';

/** The note of a chart with the review mark, when the status file has no `inReview` text of its own. */
export const MARKED_REVIEW_NOTE = 'In review. This chart differs from published solver ranges on one total, and the difference is being checked.';

/** The seat as the subject at the start of a sentence: "Cutoff", "Under the gun". */
const SEAT_SUBJECT: Record<Seat, string> = {
  UTG: 'Under the gun',
  'UTG+1': 'Under the gun plus one',
  'UTG+2': 'Under the gun plus two',
  LJ: 'Lojack',
  HJ: 'Hijack',
  CO: 'Cutoff',
  BTN: 'Button',
  SB: 'Small blind',
  BB: 'Big blind',
};

/** Where you sit, after "You are": "on the button", "in the cutoff", "under the gun". */
const SEAT_AT: Record<Seat, string> = {
  UTG: 'under the gun',
  'UTG+1': 'under the gun plus one',
  'UTG+2': 'under the gun plus two',
  LJ: 'in the lojack',
  HJ: 'in the hijack',
  CO: 'in the cutoff',
  BTN: 'on the button',
  SB: 'in the small blind',
  BB: 'in the big blind',
};

/** The short name of each situation, for a filter or a heading. */
export const SITUATION_LABEL: Record<VsRaiseSituation, string> = {
  'facing-open': 'Facing a raise',
  'facing-3bet': 'Facing a re-raise',
  'facing-4bet': 'Facing a four-bet',
  'facing-4bet-allin': 'Facing an all-in',
  'facing-5bet-allin': 'Facing an all-in after a four-bet',
};

const TITLE_TAIL: Record<VsRaiseSituation, string> = {
  'facing-open': 'facing a raise from',
  'facing-3bet': 'facing a re-raise from',
  'facing-4bet': 'facing a four-bet from',
  'facing-4bet-allin': 'facing an all-in from',
  'facing-5bet-allin': 'facing an all-in from',
};

type ChartWords = Pick<VsRaiseChart, 'situation' | 'heroSeat' | 'villainSeat' | 'sizes'>;

/** "2.5 big blinds", "100 big blinds". */
export function bigBlinds(amount: number): string {
  return `${amount} big blinds`;
}

/** "Cutoff", "Under the gun": a seat at the start of a sentence or a title. */
export function seatSubject(seat: Seat): string {
  return SEAT_SUBJECT[seat];
}

/** "on the button", "in the small blind", "under the gun". */
export function seatAt(seat: Seat): string {
  return SEAT_AT[seat];
}

/** "Button facing a raise from the cutoff". */
export function vsRaiseTitle(chart: ChartWords): string {
  return `${seatSubject(chart.heroSeat)} ${TITLE_TAIL[chart.situation]} ${seatPhrase(chart.villainSeat)}`;
}

/** The betting so far in one sentence: "Cutoff raised to 2.5 big blinds and the button re-raised to 7.5 big blinds." */
export function vsRaiseDescription(chart: ChartWords): string {
  const { heroSeat, villainSeat, sizes } = chart;
  const open = bigBlinds(sizes.openToBb);
  const threeBet = bigBlinds(sizes.threeBetToBb ?? 0);
  switch (chart.situation) {
    case 'facing-open':
      return `${seatSubject(villainSeat)} raised to ${open} and it is your turn ${seatAt(heroSeat)}.`;
    case 'facing-3bet':
      return `${seatSubject(heroSeat)} raised to ${open} and ${seatPhrase(villainSeat)} re-raised to ${threeBet}.`;
    case 'facing-4bet':
      return `${seatSubject(villainSeat)} raised to ${open}, ${seatPhrase(heroSeat)} re-raised to ${threeBet} and ${seatPhrase(villainSeat)} four-bet to ${bigBlinds(sizes.fourBetToBb ?? 0)}.`;
    case 'facing-4bet-allin':
      return `${seatSubject(villainSeat)} raised to ${open}, ${seatPhrase(heroSeat)} re-raised to ${threeBet} and ${seatPhrase(villainSeat)} went all-in for ${bigBlinds(sizes.stackBb)}.`;
    case 'facing-5bet-allin':
      return `${seatSubject(heroSeat)} raised to ${open}, ${seatPhrase(villainSeat)} re-raised to ${threeBet}, ${seatPhrase(heroSeat)} four-bet to ${bigBlinds(sizes.fourBetToBb ?? 0)} and ${seatPhrase(villainSeat)} went all-in for ${bigBlinds(sizes.stackBb)}.`;
  }
}

/** The practice question: "You are on the button. The cutoff raised to 2.5 big blinds. What do you do?" */
export function vsRaisePrompt(chart: ChartWords): string {
  const { heroSeat, villainSeat, sizes } = chart;
  const villain = capitalise(seatPhrase(villainSeat));
  const ask = 'What do you do?';
  switch (chart.situation) {
    case 'facing-open':
      return `You are ${seatAt(heroSeat)}. ${villain} raised to ${bigBlinds(sizes.openToBb)}. ${ask}`;
    case 'facing-3bet':
      return `You raised to ${bigBlinds(sizes.openToBb)} from ${seatPhrase(heroSeat)}. ${villain} re-raised to ${bigBlinds(sizes.threeBetToBb ?? 0)}. ${ask}`;
    case 'facing-4bet':
      return `You re-raised to ${bigBlinds(sizes.threeBetToBb ?? 0)} from ${seatPhrase(heroSeat)}. ${villain} four-bet to ${bigBlinds(sizes.fourBetToBb ?? 0)}. ${ask}`;
    case 'facing-4bet-allin':
      return `You re-raised to ${bigBlinds(sizes.threeBetToBb ?? 0)} from ${seatPhrase(heroSeat)}. ${villain} went all-in for ${bigBlinds(sizes.stackBb)}. ${ask}`;
    case 'facing-5bet-allin':
      return `You raised to ${bigBlinds(sizes.openToBb)} from ${seatPhrase(heroSeat)}, ${seatPhrase(villainSeat)} re-raised to ${bigBlinds(sizes.threeBetToBb ?? 0)} and you four-bet to ${bigBlinds(sizes.fourBetToBb ?? 0)}. ${villain} went all-in for ${bigBlinds(sizes.stackBb)}. ${ask}`;
  }
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The button text of an action, from the chart itself: "Fold", "Call 2.5bb", "Three-bet to
 * 7.5bb", "All-in 100bb". The all-in keeps its own name; it is never called a four-bet size.
 */
export function actionLabel(chart: Pick<VsRaiseChart, 'callLabel' | 'raiseLabel' | 'allinLabel'>, action: VsRaiseAction): string {
  switch (action) {
    case 'fold':
      return 'Fold';
    case 'call':
      return chart.callLabel;
    case 'raise':
      return chart.raiseLabel ?? 'Raise';
    case 'allin':
      return chart.allinLabel ?? 'All-in';
  }
}

/** The action label for a sentence: "Three-bet to 7.5 big blinds". */
export function actionLabelInWords(chart: Pick<VsRaiseChart, 'callLabel' | 'raiseLabel' | 'allinLabel'>, action: VsRaiseAction): string {
  return spellOutBigBlinds(actionLabel(chart, action));
}

/** Legend line for a cell outside the hero's range. */
export const NOT_IN_RANGE_LABEL = 'Not in your range here';
export const NOT_IN_RANGE_DETAIL = 'You almost never hold this hand at this point, so the chart leaves it empty and striped, not blue like a fold.';

/** Legend line for the close mark on these charts. */
export function vsRaiseCloseText(thresholdBb: number = VS_RAISE_CLOSE_THRESHOLD_BB): string {
  return `Close decision: the two best actions are within ${thresholdBb} big blinds of each other`;
}

/**
 * One sentence with the solve's shares after an answer: "The solve calls 60% and three-bets
 * 40% of the time with this hand." Actions at 0% are left out.
 */
export function describeShares(chart: Pick<VsRaiseChart, 'actions' | 'situation'>, shares: Partial<Record<VsRaiseAction, number>>): string {
  const verbs: Record<VsRaiseAction, string> = { fold: 'folds', call: 'calls', raise: 'raises', allin: 'goes all-in' };
  if (chart.actions.includes('raise')) verbs.raise = raiseVerb(chart);
  const parts = chart.actions
    .filter((action) => (shares[action] ?? 0) > 0)
    .map((action) => `${verbs[action]} ${formatShare(shares[action] ?? 0)}`);
  if (parts.length === 0) return 'The solve has no play stored for this hand.';
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `The solve ${list} of the time with this hand.`;
}

function raiseVerb(chart: Pick<VsRaiseChart, 'situation'>): string {
  return chart.situation === 'facing-open' ? 'three-bets' : 'four-bets';
}

/** "60%", "under 1%", "100%". Shares come rounded to 0.1. */
export function formatShare(pct: number): string {
  if (pct > 0 && pct < 1) return 'under 1%';
  return `${Math.round(pct)}%`;
}
