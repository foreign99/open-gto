/**
 * The line logic of the preflop library: walk the betting seat by seat. Given a table, an open
 * size and the actions chosen so far, it says who acts next, which chart that seat reads (or
 * that the chart is held, or that the line is not solved), and which actions can come next with
 * how often the seat takes each. No React in here.
 *
 * What the data can follow: an opening chart for each seat when everyone before folded; at the
 * six-player 2.5bb table also the chart facing one open (fold, call, three-bet) and the opener's
 * chart facing one three-bet (fold, call, all-in). The seats after a three-bettor are taken to
 * fold, as those charts assume. Everything else is "not solved".
 */
import { getSeatsForFormat, type PreflopChart, type PreflopDataset, type Seat, type TableFormat } from '@schema/preflop.types';
import type { VsRaiseAction, VsRaiseChart, VsRaiseSituation } from '@schema/vs-raise.types';
import { findOpenChart } from './charts';
import { openingPercentage, seatPhrase } from './preflop';
import { findVsRaiseChart, type VsRaiseLibrary } from './vs-raise';
import { actionLabel, seatSubject } from './vs-raise-labels';
import { ACTION_ORDER } from './vs-raise-view';

export type WalkAction = VsRaiseAction;

export const ACTION_CODE: Record<WalkAction, string> = { fold: 'f', call: 'c', raise: 'r', allin: 'a' };

/** Where the charts come from. The vs-raise library is used only when it matches the table. */
export interface WalkSource {
  format: TableFormat;
  openSizeBb: number;
  opening: PreflopDataset;
  vsRaise: VsRaiseLibrary | null;
  /** Ids of facing-a-raise charts that are in the data but held back. */
  heldIds: ReadonlySet<string>;
}

export type WalkChartRef = { kind: 'open'; chart: PreflopChart } | { kind: 'vs-raise'; chart: VsRaiseChart };

export type WalkStatus = 'chart' | 'held' | 'ended' | 'not-solved';

export interface WalkOption {
  action: WalkAction;
  /** Button text: "Fold", "Raise 2.5bb", "Three-bet to 7.5bb". */
  label: string;
  /** Share of the seat's hands that take this action, 0 to 100. */
  pct: number;
  /** "26.8%". */
  pctText: string;
  enabled: boolean;
  /** Why a disabled action cannot be followed. */
  reason?: string;
}

export interface WalkChip {
  seat: Seat;
  /** "raised to 2.5bb". */
  text: string;
  /** Position in the action list, or null for a fold the charts take for granted. */
  actionIndex: number | null;
}

export interface WalkState {
  status: WalkStatus;
  /** The seat to act. Null when the line has ended or is not solved. */
  seat: Seat | null;
  chart: WalkChartRef | null;
  /** The line in words, for the heading. */
  heading: string;
  /** The held, ended or not-solved text. Null while a chart is shown. */
  message: string | null;
  chips: WalkChip[];
  options: WalkOption[];
  /** The actions that were followed. Shorter than the ones asked for when the rest was not valid. */
  actions: WalkAction[];
}

export const HELD_MESSAGE = 'This chart is held back and is not shown yet.';
const ONLY_OPENING = 'Not solved yet. At this table size only the opening charts exist.';
const COLD_CALL = 'Not solved yet. The data has no chart for a call with players still to act behind.';
const NO_CHART = 'Not solved yet. There is no chart for the next seat after that raise.';
const SMALL_FOUR_BET = 'Not solved yet. The charts only have the all-in four-bet.';

type Node =
  | { kind: 'open'; seat: Seat }
  | { kind: 'facing-open'; opener: Seat; seat: Seat }
  | { kind: 'facing-3bet'; opener: Seat; bettor: Seat }
  | { kind: 'facing-allin'; opener: Seat; bettor: Seat }
  | { kind: 'ended'; message: string }
  | { kind: 'not-solved'; message: string };

type Lookup =
  | { status: 'chart'; ref: WalkChartRef }
  | { status: 'held' }
  | { status: 'ended' | 'not-solved'; message: string };

interface Frame {
  node: Node;
  chips: WalkChip[];
}

function seatsOf(src: WalkSource): readonly Seat[] {
  return getSeatsForFormat(src.format);
}

function seatAfter(src: WalkSource, seat: Seat): Seat | null {
  const seats = seatsOf(src);
  return seats[seats.indexOf(seat) + 1] ?? null;
}

function lastSeat(src: WalkSource): Seat {
  const seats = seatsOf(src);
  return seats[seats.length - 1];
}

/** The id the data uses for a facing-a-raise chart. */
export function vsRaiseChartId(format: TableFormat, hero: Seat, villain: Seat, situation: VsRaiseSituation, openSizeBb: number): string {
  return `cash-100bb-${format}-${hero}-vs-${villain}-${situation}-${openSizeBb}`;
}

function vsLookup(src: WalkSource, situation: VsRaiseSituation, hero: Seat, villain: Seat): Lookup {
  const library = src.vsRaise;
  if (!library || library.format !== src.format || library.openSizeBb !== src.openSizeBb) {
    return { status: 'not-solved', message: ONLY_OPENING };
  }
  const chart = findVsRaiseChart(library, situation, hero, villain);
  if (chart) return { status: 'chart', ref: { kind: 'vs-raise', chart } };
  if (src.heldIds.has(vsRaiseChartId(src.format, hero, villain, situation, src.openSizeBb))) return { status: 'held' };
  return { status: 'not-solved', message: NO_CHART };
}

function lookup(src: WalkSource, node: Node): Lookup {
  switch (node.kind) {
    case 'open': {
      const chart = findOpenChart(src.opening, node.seat, src.openSizeBb);
      if (!chart) return { status: 'not-solved', message: `There is no opening chart for ${seatPhrase(node.seat)}.` };
      return { status: 'chart', ref: { kind: 'open', chart } };
    }
    case 'facing-open':
      return vsLookup(src, 'facing-open', node.seat, node.opener);
    case 'facing-3bet':
      return vsLookup(src, 'facing-3bet', node.opener, node.bettor);
    case 'facing-allin':
      return vsLookup(src, 'facing-4bet-allin', node.bettor, node.opener);
    case 'ended':
    case 'not-solved':
      return { status: node.kind, message: node.message };
  }
}

function seatToAct(node: Node): Seat | null {
  switch (node.kind) {
    case 'open':
    case 'facing-open':
      return node.seat;
    case 'facing-3bet':
      return node.opener;
    case 'facing-allin':
      return node.bettor;
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------

function afterFold(src: WalkSource, node: Node): Node {
  switch (node.kind) {
    case 'open': {
      const next = seatAfter(src, node.seat);
      if (next === null || next === lastSeat(src)) return { kind: 'ended', message: 'Everyone folded to the big blind, who wins the pot.' };
      return { kind: 'open', seat: next };
    }
    case 'facing-open': {
      const next = seatAfter(src, node.seat);
      if (next === null) return { kind: 'ended', message: `Everyone folded. ${seatSubject(node.opener)} wins the pot.` };
      return { kind: 'facing-open', opener: node.opener, seat: next };
    }
    case 'facing-3bet':
      return { kind: 'ended', message: `${seatSubject(node.opener)} folds and ${seatPhrase(node.bettor)} wins the pot.` };
    case 'facing-allin':
      return { kind: 'ended', message: `${seatSubject(node.bettor)} folds and ${seatPhrase(node.opener)} wins the pot.` };
    default:
      return node;
  }
}

function afterCall(src: WalkSource, node: Node): Node {
  switch (node.kind) {
    case 'facing-open':
      if (node.seat === lastSeat(src)) return { kind: 'ended', message: 'The big blind calls. The hand goes to the flop with two players.' };
      return { kind: 'not-solved', message: COLD_CALL };
    case 'facing-3bet':
      return { kind: 'ended', message: `${seatSubject(node.opener)} calls. The hand goes to the flop with two players.` };
    case 'facing-allin':
      return { kind: 'ended', message: `${seatSubject(node.bettor)} calls. Both players are all-in before the flop.` };
    default:
      return node;
  }
}

function afterRaise(src: WalkSource, node: Node): Node {
  switch (node.kind) {
    case 'open': {
      const next = seatAfter(src, node.seat);
      return next === null ? { kind: 'not-solved', message: NO_CHART } : { kind: 'facing-open', opener: node.seat, seat: next };
    }
    case 'facing-open':
      return { kind: 'facing-3bet', opener: node.opener, bettor: node.seat };
    default:
      return { kind: 'not-solved', message: SMALL_FOUR_BET };
  }
}

function afterAllin(node: Node): Node {
  if (node.kind === 'facing-3bet') return { kind: 'facing-allin', opener: node.opener, bettor: node.bettor };
  return { kind: 'not-solved', message: SMALL_FOUR_BET };
}

function nextNode(src: WalkSource, node: Node, action: WalkAction): Node {
  switch (action) {
    case 'fold':
      return afterFold(src, node);
    case 'call':
      return afterCall(src, node);
    case 'raise':
      return afterRaise(src, node);
    case 'allin':
      return afterAllin(node);
  }
}

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** What a seat did, from the chart's own label: "folded", "raised to 2.5bb", "re-raised to 7.5bb". */
function chipText(ref: WalkChartRef, action: WalkAction): string {
  if (action === 'fold') return 'folded';
  if (action === 'call') return 'called';
  if (ref.kind === 'open') return ref.chart.raiseLabel.replace(/^Raise to/, 'raised to');
  if (action === 'allin') return actionLabel(ref.chart, 'allin').replace(/^All-in /, 'went all-in for ');
  return lowerFirst(actionLabel(ref.chart, 'raise')).replace(/^three-bet to/, 're-raised to');
}

/** "7.5bb", or an empty string when the chart that holds the size is not shown. */
function sizeText(bb: number | null | undefined): string {
  return bb ? ` to ${bb}bb` : '';
}

/** What a seat raises to at this table size: the small blind goes half a big blind further. */
function openTo(src: WalkSource, seat: Seat): number {
  return seat === 'SB' ? src.openSizeBb + 0.5 : src.openSizeBb;
}

function headingOf(src: WalkSource, node: Node, ref: WalkChartRef | null): string {
  if (node.kind === 'ended' || node.kind === 'not-solved') return node.message;
  const chart = ref?.kind === 'vs-raise' ? ref.chart : null;
  const toAct = seatToAct(node) as Seat;
  const act = `${seatSubject(toAct)} to act.`;
  switch (node.kind) {
    case 'open': {
      const first = seatsOf(src)[0] === node.seat;
      return first ? act : `Folded to ${seatPhrase(node.seat)}. ${act}`;
    }
    case 'facing-open':
      return `${seatSubject(node.opener)} raised${sizeText(chart?.sizes.openToBb ?? openTo(src, node.opener))}. ${act}`;
    case 'facing-3bet':
      return `${seatSubject(node.opener)} raised${sizeText(chart?.sizes.openToBb ?? openTo(src, node.opener))} and ${seatPhrase(node.bettor)} re-raised${sizeText(chart?.sizes.threeBetToBb)}. ${act}`;
    case 'facing-allin':
      return `${seatSubject(node.opener)} raised, ${seatPhrase(node.bettor)} re-raised and ${seatPhrase(node.opener)} went all-in. ${act}`;
  }
}

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

/** Shares under this are not offered: the solve never takes the action here. */
const MIN_OFFER_PCT = 0.05;

function formatPct(pct: number): string {
  return `${pct.toFixed(1)}%`;
}

function sharesOf(ref: WalkChartRef): { action: WalkAction; label: string; pct: number }[] {
  if (ref.kind === 'open') {
    const raise = openingPercentage(ref.chart);
    return [
      { action: 'fold', label: 'Fold', pct: 100 - raise },
      { action: 'raise', label: ref.chart.raiseLabel.replace(/^Raise to /, 'Raise '), pct: raise },
    ];
  }
  const chart = ref.chart;
  return ACTION_ORDER.filter((action) => chart.actions.includes(action)).map((action) => ({
    action,
    label: actionLabel(chart, action),
    pct: chart.totals[action] ?? 0,
  }));
}

function optionsFor(src: WalkSource, node: Node, ref: WalkChartRef): WalkOption[] {
  return sharesOf(ref)
    .filter((share) => share.pct >= MIN_OFFER_PCT)
    .map((share) => {
      const after = lookup(src, nextNode(src, node, share.action));
      const solved = after.status !== 'not-solved';
      return {
        action: share.action,
        label: share.label,
        pct: share.pct,
        pctText: formatPct(share.pct),
        enabled: solved,
        ...(after.status === 'not-solved' ? { reason: after.message } : {}),
      };
    });
}

// ---------------------------------------------------------------------------
// The walk
// ---------------------------------------------------------------------------

function startFrame(src: WalkSource): Frame {
  return { node: { kind: 'open', seat: seatsOf(src)[0] }, chips: [] };
}

function assumedFolds(src: WalkSource, after: Seat): WalkChip[] {
  const chips: WalkChip[] = [];
  for (let seat = seatAfter(src, after); seat; seat = seatAfter(src, seat)) {
    chips.push({ seat, text: 'folds, as the chart assumes', actionIndex: null });
  }
  return chips;
}

function advance(src: WalkSource, frame: Frame, action: WalkAction, ref: WalkChartRef): Frame {
  const seat = seatToAct(frame.node) as Seat;
  const actionIndex = frame.chips.filter((chip) => chip.actionIndex !== null).length;
  const chips = [...frame.chips, { seat, text: chipText(ref, action), actionIndex }];
  if (frame.node.kind === 'facing-open' && action === 'raise') chips.push(...assumedFolds(src, seat));
  return { node: nextNode(src, frame.node, action), chips };
}

function stateOf(src: WalkSource, frame: Frame, actions: WalkAction[]): WalkState {
  const found = lookup(src, frame.node);
  const ref = found.status === 'chart' ? found.ref : null;
  const base = { seat: seatToAct(frame.node), chips: frame.chips, actions };
  const heading = headingOf(src, frame.node, ref);
  if (found.status === 'chart') {
    return { ...base, status: 'chart', chart: found.ref, heading, message: null, options: optionsFor(src, frame.node, found.ref) };
  }
  if (found.status === 'held') return { ...base, status: 'held', chart: null, heading, message: HELD_MESSAGE, options: [] };
  return { ...base, status: found.status, chart: null, heading, message: found.message, options: [] };
}

/**
 * The state after following `wanted` from the start. It stops at the first action the state
 * does not offer or cannot follow, so a bad line gives its longest valid prefix.
 */
export function walkLine(src: WalkSource, wanted: readonly WalkAction[]): WalkState {
  let frame = startFrame(src);
  const followed: WalkAction[] = [];
  for (const action of wanted) {
    const found = lookup(src, frame.node);
    if (found.status !== 'chart') break;
    const option = optionsFor(src, frame.node, found.ref).find((o) => o.action === action);
    if (!option?.enabled) break;
    frame = advance(src, frame, action, found.ref);
    followed.push(action);
  }
  return stateOf(src, frame, followed);
}

// ---------------------------------------------------------------------------
// Address
// ---------------------------------------------------------------------------

export interface WalkQuery {
  format: TableFormat;
  openSizeBb: number;
  /** The raw action codes, not yet checked against the data. */
  codes: string[];
}

export const DEFAULT_WALK_SIZE_BB = 2.5;

/** The table raise sizes that have opening charts: three at six players, one at nine. */
export function walkSizes(format: TableFormat): readonly number[] {
  return format === '9max' ? [DEFAULT_WALK_SIZE_BB] : [2, 2.5, 3];
}

/** True when the facing-a-raise charts apply: six players at the 2.5bb table size. */
export function hasRaiseCharts(format: TableFormat, openSizeBb: number): boolean {
  return format === '6max' && openSizeBb === DEFAULT_WALK_SIZE_BB;
}

/** Reads `?t=6&s=2.5&a=f,f,r`. Anything missing or odd falls back to six players and 2.5bb. */
export function parseWalkQuery(search: string): WalkQuery {
  const params = new URLSearchParams(search.replace(/^\?/, ''));
  const format: TableFormat = params.get('t') === '9' ? '9max' : '6max';
  const size = Number(params.get('s'));
  const raw = params.get('a');
  return {
    format,
    openSizeBb: walkSizes(format).includes(size) ? size : DEFAULT_WALK_SIZE_BB,
    codes: raw ? raw.split(',') : [],
  };
}

/** Turns codes into actions, stopping at the first one that is not a known code. */
export function actionsFromCodes(codes: readonly string[]): WalkAction[] {
  const actions: WalkAction[] = [];
  for (const code of codes) {
    const action = (Object.keys(ACTION_CODE) as WalkAction[]).find((key) => ACTION_CODE[key] === code);
    if (!action) break;
    actions.push(action);
  }
  return actions;
}

/** The codes of a line, as they sit in the address. */
export function codesOf(actions: readonly WalkAction[]): string[] {
  return actions.map((action) => ACTION_CODE[action]);
}

/** The query that holds a line: `t=6&s=2.5&a=f,f,r`. */
export function buildWalkQuery(format: TableFormat, openSizeBb: number, actions: readonly WalkAction[]): string {
  const line = codesOf(actions).join(',');
  return `t=${format === '9max' ? 9 : 6}&s=${openSizeBb}${line ? `&a=${line}` : ''}`;
}
