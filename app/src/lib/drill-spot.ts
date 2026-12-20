/**
 * "Drill one spot": the model of a single chart as a drill sees it. Given any chart the app
 * ships (an opening chart or a facing-a-raise chart, six or nine players) it works out the
 * answer buttons, the hands that can be dealt with what the solve plays and what each action is
 * worth, the table with every seat's chips and what it did, and the action so far. Everything
 * comes from the chart; nothing is written per spot. No React in here.
 */
import { getComboCount, getSeatsForFormat, type PreflopChart, type Seat, type TableFormat } from '@schema/preflop.types';
import type { VsRaiseAction, VsRaiseChart } from '@schema/vs-raise.types';
import { raiseFrequency } from './charts';
import { mostPlayedAction } from './chart-style';
import { closeThresholdOf } from './close-mark';
import type { WalkChartRef } from './hand-play';
import { openingPercentage } from './preflop';
import { getVsRaiseCell } from './vs-raise';
import { seatSubject, vsRaiseTitle } from './vs-raise-labels';

export type SpotAction = VsRaiseAction;

/** One answer button. `name` is the large word; `size` the line under it. */
export interface SpotOption {
  action: SpotAction;
  name: string;
  size: string;
  /** The key that answers with it. */
  key: string;
}

/** A hand that can be dealt, with what the solve does with it. */
export interface SpotHand {
  hand: string;
  combos: number;
  /** How often the hand reaches this decision, 0 to 1. Always 1 in an opening chart. */
  reach: number;
  /** Share of each action, 0 to 100. */
  shares: Partial<Record<SpotAction, number>>;
  /** Big blinds of each action compared with folding. Null when the chart stores none for this hand. */
  ev: Partial<Record<SpotAction, number>> | null;
  /** True when the chart marks the hand as a close decision. */
  close: boolean;
}

export type SeatState = 'folded' | 'waiting' | 'villain' | 'hero';

export interface SpotSeat {
  seat: Seat;
  state: SeatState;
  /** Big blinds still behind. */
  stack: number;
  /** Big blinds in front of the seat (blinds included, folded blinds too). */
  put: number;
  /** What the seat shows under its name: "Fold", "Raise 2.5bb", "Your turn", "Yet to act". */
  said: string;
  dealer: boolean;
  /** Which chips are drawn: the blind posted, or a bet. */
  chips: 'blind' | 'bet' | null;
}

export type StripTone = 'quiet' | 'raise' | 'you';

/** One step of the action so far. */
export interface StripStep {
  seat: Seat;
  text: string;
  tone: StripTone;
}

export interface SpotTable {
  seats: SpotSeat[];
  pot: number;
  /** The whole picture in words, for a screen reader. */
  summary: string;
}

export interface DrillSpot {
  /** The chart's own id. It is also the id in the address. */
  id: string;
  kind: 'open' | 'vs-raise';
  format: TableFormat;
  heroSeat: Seat;
  title: string;
  /** The settings chips: "Six players", "100bb deep", "Raise to 2.5bb". */
  facts: string[];
  options: SpotOption[];
  /** Every hand that can be dealt, by name. */
  hands: Record<string, SpotHand>;
  /** True when the chart carries a value for at least one dealable hand. */
  hasEv: boolean;
  closeThresholdBb: number;
  /** True for the charts from a solve that is still being checked. */
  inReview: boolean;
  /** The In review text of a chart with the review mark. Absent: the shared note applies. */
  reviewNote?: string;
  table: SpotTable;
  strip: StripStep[];
  /** The line right of the question: "Pot 4bb, 1.5bb to call". */
  situationLine: string;
  /** What the chart behind the drill is, so the screen can draw the real chart. */
  ref: WalkChartRef;
}

export const STACK_BB = 100;
const SMALL_BLIND_BB = 0.5;
const BIG_BLIND_BB = 1;
const KEYS: Record<SpotAction, string> = { fold: 'F', call: 'C', raise: 'R', allin: 'A' };

/** "2.5", "97.5", "100": no trailing zeros. */
export function bb(amount: number): string {
  return `${Number(amount.toFixed(2))}`;
}

// ---------------------------------------------------------------------------
// The table
// ---------------------------------------------------------------------------

type ActKind = 'fold' | 'raise' | 'reraise' | 'allin';

interface Act {
  seat: Seat;
  kind: ActKind;
  toBb: number;
}

function seatsBetween(order: readonly Seat[], from: number, to: number): Seat[] {
  return order.slice(from + 1, to);
}

const fold = (seat: Seat): Act => ({ seat, kind: 'fold', toBb: 0 });

/** What happened before the hero's turn, in order, from the chart's own sizes. */
function actsOpen(order: readonly Seat[], hero: Seat): Act[] {
  return order.slice(0, order.indexOf(hero)).map(fold);
}

function actsVsRaise(order: readonly Seat[], chart: VsRaiseChart): Act[] {
  const { sizes, situation, heroSeat, villainSeat } = chart;
  const hero = order.indexOf(heroSeat);
  const villain = order.indexOf(villainSeat);
  const before = (index: number) => order.slice(0, index).map(fold);
  const between = (from: number, to: number) => seatsBetween(order, from, to).map(fold);
  const after = (index: number) => order.slice(index + 1).map(fold);
  const threeBetTo = sizes.threeBetToBb ?? 0;
  if (situation === 'facing-open') {
    return [...before(villain), { seat: villainSeat, kind: 'raise', toBb: sizes.openToBb }, ...between(villain, hero)];
  }
  if (situation === 'facing-3bet') {
    return [
      ...before(hero),
      { seat: heroSeat, kind: 'raise', toBb: sizes.openToBb },
      ...between(hero, villain),
      { seat: villainSeat, kind: 'reraise', toBb: threeBetTo },
      ...after(villain),
    ];
  }
  if (situation === 'facing-5bet-allin') {
    return [
      ...before(hero),
      { seat: heroSeat, kind: 'raise', toBb: sizes.openToBb },
      ...between(hero, villain),
      { seat: villainSeat, kind: 'reraise', toBb: threeBetTo },
      ...after(villain),
      { seat: heroSeat, kind: 'reraise', toBb: sizes.fourBetToBb ?? 0 },
      { seat: villainSeat, kind: 'allin', toBb: sizes.stackBb },
    ];
  }
  const answer: Act =
    situation === 'facing-4bet'
      ? { seat: villainSeat, kind: 'reraise', toBb: sizes.fourBetToBb ?? 0 }
      : { seat: villainSeat, kind: 'allin', toBb: sizes.stackBb };
  return [
    ...before(villain),
    { seat: villainSeat, kind: 'raise', toBb: sizes.openToBb },
    ...between(villain, hero),
    { seat: heroSeat, kind: 'reraise', toBb: threeBetTo },
    ...after(hero),
    answer,
  ];
}

const ACT_WORDS: Record<ActKind, string> = { fold: 'Fold', raise: 'Raise', reraise: 'Re-raise', allin: 'All-in' };

function actText(act: Act): string {
  return act.kind === 'fold' ? ACT_WORDS.fold : `${ACT_WORDS[act.kind]} ${bb(act.toBb)}bb`;
}

function buildTable(format: TableFormat, hero: Seat, villain: Seat | null, acts: readonly Act[]): SpotTable {
  const order = getSeatsForFormat(format);
  const put = new Map<Seat, number>();
  if (order.includes('SB')) put.set('SB', SMALL_BLIND_BB);
  if (order.includes('BB')) put.set('BB', BIG_BLIND_BB);
  const folded = new Set<Seat>();
  const last = new Map<Seat, Act>();
  for (const act of acts) {
    last.set(act.seat, act);
    if (act.kind === 'fold') folded.add(act.seat);
    else put.set(act.seat, act.toBb);
  }
  const seats = order.map((seat): SpotSeat => {
    const own = put.get(seat) ?? 0;
    const act = last.get(seat);
    const isHero = seat === hero;
    const state: SeatState = isHero ? 'hero' : seat === villain ? 'villain' : folded.has(seat) ? 'folded' : 'waiting';
    const raised = act !== undefined && act.kind !== 'fold';
    const said = isHero ? 'Your turn' : act ? actText(act) : 'Yet to act';
    const isBlind = (seat === 'SB' || seat === 'BB') && !raised;
    return {
      seat,
      state,
      stack: STACK_BB - own,
      put: own,
      said,
      dealer: seat === 'BTN',
      chips: raised ? 'bet' : own > 0 && isBlind ? 'blind' : null,
    };
  });
  const pot = seats.reduce((sum, seat) => sum + seat.put, 0);
  return { seats, pot, summary: describeTable(seats, pot, order.length) };
}

function describeTable(seats: readonly SpotSeat[], pot: number, count: number): string {
  const parts = seats.map((s) => `${seatSubject(s.seat)}: ${s.said.toLowerCase()}, ${bb(s.stack)} big blinds behind.`);
  return `${count} players, ${STACK_BB} big blinds each. ${parts.join(' ')} Pot ${bb(pot)} big blinds.`;
}

function stripOf(acts: readonly Act[], hero: Seat): StripStep[] {
  const steps = acts.map((act): StripStep => ({ seat: act.seat, text: actText(act).toLowerCase(), tone: act.kind === 'fold' ? 'quiet' : 'raise' }));
  return [...steps, { seat: hero, text: 'your turn', tone: 'you' }];
}

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

function foldSize(heroPut: number): string {
  return heroPut > 0 ? `Give up the ${bb(heroPut)}bb` : 'Give up the hand';
}

function vsRaiseOptions(chart: VsRaiseChart, heroPut: number): SpotOption[] {
  const { sizes, situation } = chart;
  const sizeOf = (action: SpotAction): string => {
    if (action === 'fold') return foldSize(heroPut);
    if (action === 'call') return `Put in ${bb(sizes.toCallBb)}bb more`;
    if (action === 'raise') return `Raise to ${bb(sizes.raiseToBb ?? 0)}bb`;
    return `All-in for ${bb(sizes.allinToBb ?? sizes.stackBb)}bb`;
  };
  const nameOf = (action: SpotAction): string => {
    if (action === 'fold') return 'Fold';
    if (action === 'call') return 'Call';
    if (action === 'allin') return 'All-in';
    return situation === 'facing-open' ? 'Three-bet' : 'Four-bet';
  };
  return chart.actions.map((action) => ({ action, name: nameOf(action), size: sizeOf(action), key: KEYS[action] }));
}

/** An opening chart offers fold and raise, plus call or all-in when some hand of it uses them. */
function openOptions(chart: PreflopChart, heroPut: number): SpotOption[] {
  const hands = Object.values(chart.hands);
  const uses = (pick: (hand: PreflopChart['hands'][string]) => number) => hands.some((hand) => pick(hand) > 0);
  const options: SpotOption[] = [{ action: 'fold', name: 'Fold', size: foldSize(heroPut), key: KEYS.fold }];
  if (uses((hand) => hand.call)) options.push({ action: 'call', name: 'Call', size: 'Complete the blind', key: KEYS.call });
  options.push({ action: 'raise', name: 'Raise', size: chart.raiseLabel, key: KEYS.raise });
  return options;
}

// ---------------------------------------------------------------------------
// Hands
// ---------------------------------------------------------------------------

function openHands(chart: PreflopChart, options: readonly SpotOption[]): Record<string, SpotHand> {
  const actions = options.map((option) => option.action);
  const hands: Record<string, SpotHand> = {};
  for (const [hand, freq] of Object.entries(chart.hands)) {
    const all: Record<SpotAction, number> = { fold: freq.fold, call: freq.call, raise: raiseFrequency(freq), allin: 0 };
    const gap = typeof freq.evGapBb === 'number' && Number.isFinite(freq.evGapBb) ? freq.evGapBb : null;
    hands[hand] = {
      hand,
      combos: getComboCount(hand),
      reach: 1,
      shares: Object.fromEntries(actions.map((action) => [action, all[action]])),
      ev: gap === null ? null : { fold: 0, raise: gap },
      close: freq.close === true,
    };
  }
  return hands;
}

function vsRaiseHands(chart: VsRaiseChart): Record<string, SpotHand> {
  const hands: Record<string, SpotHand> = {};
  for (const hand of Object.keys(chart.hands)) {
    const cell = getVsRaiseCell(chart, hand);
    if (!cell || !cell.inRange || cell.shares === null || cell.best === null) continue;
    hands[hand] = { hand, combos: cell.combos, reach: cell.weight, shares: cell.shares, ev: cell.ev, close: cell.isClose };
  }
  return hands;
}

function hasAnyEv(hands: Record<string, SpotHand>): boolean {
  return Object.values(hands).some((hand) => hand.ev !== null);
}

// ---------------------------------------------------------------------------
// The spot
// ---------------------------------------------------------------------------

function tableWord(format: TableFormat): string {
  return format === '6max' ? 'Six players' : 'Nine players';
}

function openSpot(chart: PreflopChart): DrillSpot | null {
  if (chart.situation !== 'open') return null;
  const order = getSeatsForFormat(chart.format);
  const acts = actsOpen(order, chart.heroSeat);
  const table = buildTable(chart.format, chart.heroSeat, null, acts);
  const heroPut = table.seats.find((seat) => seat.state === 'hero')?.put ?? 0;
  const options = openOptions(chart, heroPut);
  const hands = openHands(chart, options);
  return {
    id: chart.id,
    kind: 'open',
    format: chart.format,
    heroSeat: chart.heroSeat,
    title: `${seatSubject(chart.heroSeat)}, first to act`,
    facts: [tableWord(chart.format), `${STACK_BB}bb deep`, chart.raiseLabel],
    options,
    hands,
    hasEv: hasAnyEv(hands),
    closeThresholdBb: closeThresholdOf(chart),
    inReview: false,
    table,
    strip: stripOf(acts, chart.heroSeat),
    situationLine: `Pot ${bb(table.pot)}bb`,
    ref: { kind: 'open', chart },
  };
}

function vsRaiseSpot(chart: VsRaiseChart): DrillSpot {
  const acts = actsVsRaise(getSeatsForFormat(chart.format), chart);
  const table = buildTable(chart.format, chart.heroSeat, chart.villainSeat, acts);
  const hands = vsRaiseHands(chart);
  const { sizes } = chart;
  const facts = [tableWord(chart.format), `${STACK_BB}bb deep`, `Raise to ${bb(sizes.openToBb)}bb`];
  facts.push(sizes.toCallBb > 0 ? `${bb(sizes.toCallBb)}bb to call` : 'Nothing to call');
  return {
    id: chart.id,
    kind: 'vs-raise',
    format: chart.format,
    heroSeat: chart.heroSeat,
    title: vsRaiseTitle(chart),
    facts,
    options: vsRaiseOptions(chart, sizes.heroInvestedBb),
    hands,
    hasEv: hasAnyEv(hands),
    closeThresholdBb: 0.05,
    inReview: true,
    table,
    strip: stripOf(acts, chart.heroSeat),
    situationLine: `Pot ${bb(sizes.potBb)}bb, ${bb(sizes.toCallBb)}bb to call`,
    ref: { kind: 'vs-raise', chart },
  };
}

/**
 * The drill for one chart, or null when the chart cannot be drilled: an opening chart that is
 * not an opening chart, or a chart with no hand the solve stored.
 */
export function drillSpotFor(ref: WalkChartRef, reviewNote?: string): DrillSpot | null {
  const spot = ref.kind === 'open' ? openSpot(ref.chart) : vsRaiseSpot(ref.chart);
  if (!spot || Object.keys(spot.hands).length === 0) return null;
  return reviewNote ? { ...spot, reviewNote } : spot;
}

/** True when the chart can be drilled, without building the spot. The Learn screens use it to decide on the button. */
export function canDrillChart(ref: WalkChartRef): boolean {
  if (ref.kind === 'open') return ref.chart.situation === 'open' && Object.keys(ref.chart.hands).length > 0;
  return Object.values(ref.chart.hands).some((cell) => cell.inRange && cell.best !== null);
}

/** The action the solve plays most with a hand; a tie goes to the less aggressive action. */
export function mostPlayedOf(hand: Pick<SpotHand, 'shares'>): SpotAction {
  return mostPlayedAction(hand.shares) ?? 'fold';
}

/** Hands of the dealing pool that are close decisions. */
export function closeHandNames(spot: DrillSpot): string[] {
  return Object.values(spot.hands)
    .filter((hand) => hand.close)
    .map((hand) => hand.hand);
}

/** The real solver totals of the chart: the share of all the hands the hero holds here that takes each action, 0 to 100. */
export function spotTotals(spot: DrillSpot): Partial<Record<SpotAction, number>> {
  if (spot.ref.kind === 'vs-raise') return spot.ref.chart.totals;
  const raise = openingPercentage(spot.ref.chart);
  return { fold: 100 - raise, raise };
}
