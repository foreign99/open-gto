/**
 * Data access for the facing-a-raise charts. Screens read the charts only through a library
 * made by `createVsRaiseLibrary` (or `loadVsRaiseLibrary`), which keeps the ready charts and
 * drops the rest. A chart the status file marks not ready is therefore never listed, never
 * found by id (so an address cannot open it) and never dealt in practice.
 */
import { getComboCount, getSeatsForFormat, type Seat } from '@schema/preflop.types';
import {
  VS_RAISE_CLOSE_THRESHOLD_BB,
  VS_RAISE_MIN_WEIGHT,
  type VsRaiseAction,
  type VsRaiseChart,
  type VsRaiseDataset,
  type VsRaiseSituation,
  type VsRaiseStatusFile,
} from '@schema/vs-raise.types';
import { actionLabel, MARKED_REVIEW_NOTE, NOT_IN_RANGE_DETAIL, NOT_IN_RANGE_LABEL, vsRaiseCloseText } from './vs-raise-labels';

export type { VsRaiseAction, VsRaiseChart, VsRaiseSituation } from '@schema/vs-raise.types';

/** The ready charts of one data file, with their notes resolved to text. */
export interface VsRaiseLibrary {
  /** Header of the data file (format, stack, rake, provenance); `charts` is the ready list. */
  readonly source: VsRaiseDataset['source'];
  readonly format: VsRaiseDataset['format'];
  readonly openSizeBb: number;
  /** Ready charts only, in file order. */
  readonly charts: readonly VsRaiseChart[];
  /** Note texts of each ready chart, in the order the status file lists them. */
  readonly notes: ReadonlyMap<string, readonly string[]>;
  /** For each ready chart that carries the review mark: the text of its In review note. */
  readonly reviewNotes: ReadonlyMap<string, string>;
}

/** True when the status file lets the chart be shown. A chart with no entry is not ready. */
export function isVsRaiseChartReady(status: Pick<VsRaiseStatusFile, 'charts'>, chartId: string): boolean {
  return status.charts[chartId]?.ready === true;
}

/** Builds the library from a data file and its status file. Pure; the tests use it directly. */
export function createVsRaiseLibrary(dataset: VsRaiseDataset, status: VsRaiseStatusFile): VsRaiseLibrary {
  const charts = dataset.charts.filter((chart) => isVsRaiseChartReady(status, chart.id));
  const notes = new Map(
    charts.map((chart) => [chart.id, (status.charts[chart.id]?.notes ?? []).map((key) => status.noteTexts[key]).filter(Boolean)]),
  );
  const reviewNotes = new Map(
    charts
      .filter((chart) => status.charts[chart.id]?.reviewMark === 'in-review')
      .map((chart) => [chart.id, status.noteTexts.inReview || MARKED_REVIEW_NOTE] as const),
  );
  return { source: dataset.source, format: dataset.format, openSizeBb: dataset.openSizeBb, charts, notes, reviewNotes };
}

/** The In review note of a chart that carries the review mark, else undefined (the shared note applies). */
export function vsRaiseReviewNote(library: VsRaiseLibrary | null | undefined, chartId: string): string | undefined {
  return library?.reviewNotes.get(chartId);
}

/** Loads the six-player 2.5bb set. A separate chunk, so screens that never show it do not pay for it. */
export async function loadVsRaiseLibrary(): Promise<VsRaiseLibrary> {
  const [data, status] = await Promise.all([
    import('../data/vs-raise/cash-6max-100bb-vs-raise-2.5.json'),
    import('../data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json'),
  ]);
  return createVsRaiseLibrary(data.default as unknown as VsRaiseDataset, status.default as unknown as VsRaiseStatusFile);
}

/** Ids of charts that are in the data file but not ready. Only their ids leave this function, never the charts. */
export function heldVsRaiseChartIds(dataset: VsRaiseDataset, status: VsRaiseStatusFile): Set<string> {
  return new Set(dataset.charts.filter((chart) => !isVsRaiseChartReady(status, chart.id)).map((chart) => chart.id));
}

/**
 * The held charts' ids, each with the text of its held note (null when it has none). Only ids
 * and reasons leave this function, never the charts.
 */
export function heldVsRaiseReasons(dataset: VsRaiseDataset, status: VsRaiseStatusFile): Map<string, string | null> {
  const ids = heldVsRaiseChartIds(dataset, status);
  return new Map([...ids].map((id) => {
    const key = status.charts[id]?.heldNote;
    return [id, (key && status.noteTexts[key]) || null];
  }));
}

/** The ready charts plus the held ones' ids and reasons, for the preflop library, which says "held" where a chart would be. */
export interface VsRaiseWalkData {
  library: VsRaiseLibrary;
  held: ReadonlyMap<string, string | null>;
}

export async function loadVsRaiseWalkData(): Promise<VsRaiseWalkData> {
  const [data, status] = await Promise.all([
    import('../data/vs-raise/cash-6max-100bb-vs-raise-2.5.json'),
    import('../data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json'),
  ]);
  const dataset = data.default as unknown as VsRaiseDataset;
  const statusFile = status.default as unknown as VsRaiseStatusFile;
  return { library: createVsRaiseLibrary(dataset, statusFile), held: heldVsRaiseReasons(dataset, statusFile) };
}

export interface VsRaiseFilter {
  situation?: VsRaiseSituation;
  heroSeat?: Seat;
  villainSeat?: Seat;
}

/** Ready charts that match every field given, in file order. */
export function listVsRaiseCharts(library: VsRaiseLibrary, filter: VsRaiseFilter = {}): VsRaiseChart[] {
  return library.charts.filter(
    (chart) =>
      (filter.situation === undefined || chart.situation === filter.situation) &&
      (filter.heroSeat === undefined || chart.heroSeat === filter.heroSeat) &&
      (filter.villainSeat === undefined || chart.villainSeat === filter.villainSeat),
  );
}

/** A ready chart by id, or undefined. Use this for an id taken from an address. */
export function getVsRaiseChart(library: VsRaiseLibrary, id: string): VsRaiseChart | undefined {
  return library.charts.find((chart) => chart.id === id);
}

/** The ready chart for one spot, or undefined. */
export function findVsRaiseChart(
  library: VsRaiseLibrary,
  situation: VsRaiseSituation,
  heroSeat: Seat,
  villainSeat: Seat,
): VsRaiseChart | undefined {
  return listVsRaiseCharts(library, { situation, heroSeat, villainSeat })[0];
}

function inTableOrder(library: VsRaiseLibrary, seats: Iterable<Seat>): Seat[] {
  const order = getSeatsForFormat(library.format);
  return [...new Set(seats)].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

/** Hero seats that have a ready chart in this situation, in table order. */
export function heroSeatsFor(library: VsRaiseLibrary, situation: VsRaiseSituation): Seat[] {
  return inTableOrder(library, listVsRaiseCharts(library, { situation }).map((chart) => chart.heroSeat));
}

/** Villain seats that have a ready chart for this hero in this situation, in table order. */
export function villainSeatsFor(library: VsRaiseLibrary, situation: VsRaiseSituation, heroSeat: Seat): Seat[] {
  return inTableOrder(library, listVsRaiseCharts(library, { situation, heroSeat }).map((chart) => chart.villainSeat));
}

/** Situations that have at least one ready chart, in the order the betting goes. */
export function situationsWithCharts(library: VsRaiseLibrary): VsRaiseSituation[] {
  const order: VsRaiseSituation[] = ['facing-open', 'facing-3bet', 'facing-4bet', 'facing-4bet-allin', 'facing-5bet-allin'];
  return order.filter((situation) => library.charts.some((chart) => chart.situation === situation));
}

/** The notes to show beside a chart, as text. Empty for a chart that is not in the library. */
export function vsRaiseNotes(library: VsRaiseLibrary, chartId: string): readonly string[] {
  return library.notes.get(chartId) ?? [];
}

// ---------------------------------------------------------------------------
// Cells
// ---------------------------------------------------------------------------

/** One hand of a chart, ready for a cell, a detail sheet or a practice question. */
export interface VsRaiseCellView {
  hand: string;
  /** 6 for a pair, 4 suited, 12 offsuit. */
  combos: number;
  /** How often the hero holds this class at the decision, 0 to 1. */
  weight: number;
  /** False when the weight is under VS_RAISE_MIN_WEIGHT or the solver did not store the class: draw it grey, never ask it. */
  inRange: boolean;
  /**
   * Share of each of the chart's actions, 0 to 100. Null when the solver did not store the class.
   * Still set for a stored hand under 0.05 weight, so check `inRange` before drawing or asking it.
   */
  shares: Partial<Record<VsRaiseAction, number>> | null;
  /** Value of each action in big blinds from this decision on. Null when not stored. */
  ev: Partial<Record<VsRaiseAction, number>> | null;
  /** The same values to 0.01, for the EV view. Null when the chart has none or the hand is not stored. */
  evBb: Partial<Record<VsRaiseAction, number | null>> | null;
  /** Best action value minus second-best, in big blinds. Null when not stored. */
  gapBb: number | null;
  /**
   * True when the hand is in range and its gap is under 0.05 big blinds: the two best actions
   * are near-equal. A grey (out-of-range) hand is never close, so it never gets the mark.
   */
  isClose: boolean;
  /** The action with the highest value. Null when not stored. */
  best: VsRaiseAction | null;
  /** The action the solve takes most often. Null when not stored. */
  mostFrequent: VsRaiseAction | null;
}

/** True when the hand is in the hero's range at this decision (stored and weight at least 0.05). */
export function isInHeroRange(chart: VsRaiseChart, hand: string): boolean {
  const cell = chart.hands[hand];
  return cell !== undefined && cell.inRange && cell.heroWeight >= VS_RAISE_MIN_WEIGHT;
}

function sharesOf(chart: VsRaiseChart, hand: string): Partial<Record<VsRaiseAction, number>> | null {
  const cell = chart.hands[hand];
  if (!cell?.inRange) return null;
  return Object.fromEntries(chart.actions.map((action) => [action, cell[action] ?? 0]));
}

/** The most frequent of the chart's actions; a tie goes to the higher value. */
function mostFrequentOf(chart: VsRaiseChart, shares: Partial<Record<VsRaiseAction, number>>, ev: Partial<Record<VsRaiseAction, number>> | null): VsRaiseAction {
  return chart.actions.reduce((top, action) => {
    const diff = (shares[action] ?? 0) - (shares[top] ?? 0);
    if (diff !== 0) return diff > 0 ? action : top;
    return (ev?.[action] ?? 0) > (ev?.[top] ?? 0) ? action : top;
  });
}

/** Everything a screen needs for one hand of a chart. Undefined for a hand key that does not exist. */
export function getVsRaiseCell(chart: VsRaiseChart, hand: string): VsRaiseCellView | undefined {
  const cell = chart.hands[hand];
  if (!cell) return undefined;
  const shares = sharesOf(chart, hand);
  const inRange = isInHeroRange(chart, hand);
  return {
    hand,
    combos: getComboCount(hand),
    weight: cell.heroWeight,
    inRange,
    shares,
    ev: cell.ev,
    evBb: cell.evBb ?? null,
    gapBb: cell.gapBb,
    isClose: inRange && cell.close,
    best: cell.best,
    mostFrequent: shares ? mostFrequentOf(chart, shares, cell.ev) : null,
  };
}

/** True when the value of `action` is within the close threshold of the best value in this cell. */
export function isWithinCloseGap(cell: Pick<VsRaiseCellView, 'ev' | 'best'>, action: VsRaiseAction): boolean {
  if (!cell.ev || !cell.best) return false;
  const best = cell.ev[cell.best] ?? 0;
  const own = cell.ev[action];
  return own !== undefined && best - own < VS_RAISE_CLOSE_THRESHOLD_BB;
}

// ---------------------------------------------------------------------------
// Legend
// ---------------------------------------------------------------------------

export type VsRaiseLegendKey = VsRaiseAction | 'not-in-range' | 'close';

export interface VsRaiseLegendEntry {
  key: VsRaiseLegendKey;
  label: string;
  detail?: string;
}

/**
 * The legend a chart needs: one line for each action some in-range hand takes, a grey line
 * when some hands are outside the hero's range, and the close line when a hand is close.
 * Actions the chart offers but never takes (all-in facing an open, for example) get no line;
 * `chart.actions` still lists every action for the answer buttons.
 */
export function vsRaiseLegend(chart: VsRaiseChart): VsRaiseLegendEntry[] {
  const hands = Object.keys(chart.hands);
  const inRange = hands.filter((hand) => isInHeroRange(chart, hand));
  const entries: VsRaiseLegendEntry[] = chart.actions
    .filter((action) => inRange.some((hand) => (chart.hands[hand][action] ?? 0) > 0))
    .map((action) => ({ key: action, label: actionLabel(chart, action) }));
  if (inRange.length < hands.length) entries.push({ key: 'not-in-range', label: NOT_IN_RANGE_LABEL, detail: NOT_IN_RANGE_DETAIL });
  if (inRange.some((hand) => chart.hands[hand].close)) entries.push({ key: 'close', label: vsRaiseCloseText() });
  return entries;
}
