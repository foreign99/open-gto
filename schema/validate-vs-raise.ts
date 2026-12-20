import { ALL_CANONICAL_HANDS, getComboCount, getSeatsForFormat, type Seat } from './preflop.types.ts';
import { evBbIssues, type ValidationIssue, type ValidationResult } from './validate-preflop.ts';
import {
  VS_RAISE_ACTIONS,
  VS_RAISE_CLOSE_THRESHOLD_BB,
  VS_RAISE_SITUATIONS,
  type VsRaiseAction,
  type VsRaiseCell,
  type VsRaiseChart,
  type VsRaiseDataset,
  type VsRaiseSituation,
  type VsRaiseStatusFile,
} from './vs-raise.types.ts';

/** Cells are rounded to 0.1 with largest remainders, so they sum to 100 up to float error. */
const CELL_SUM_TOLERANCE = 0.05;
/** Listed totals come from unrounded cells; recomputing from 0.1-rounded cells moves them a little. */
const TOTALS_TOLERANCE = 0.1;
/** Weights are stored to four places, so recomputed combos drift by well under one. */
const COMBOS_TOLERANCE = 0.5;
/** A fold share under this rounds to 0.0 in the chart, which the solver counts as never. */
const NEVER_FOLDS_BELOW = 0.05;

const SITUATION_ACTIONS: Record<VsRaiseSituation, readonly VsRaiseAction[]> = {
  'facing-open': ['fold', 'call', 'raise', 'allin'],
  'facing-3bet': ['fold', 'call', 'raise', 'allin'],
  'facing-4bet': ['fold', 'call', 'allin'],
  'facing-4bet-allin': ['fold', 'call'],
  'facing-5bet-allin': ['fold', 'call'],
};

/** Situations where the hero raised first (the villain acts after the hero in the opening order). */
const HERO_OPENED: readonly VsRaiseSituation[] = ['facing-3bet', 'facing-5bet-allin'];

const LABEL_KEY: Record<VsRaiseAction, 'callLabel' | 'raiseLabel' | 'allinLabel' | null> = {
  fold: null,
  call: 'callLabel',
  raise: 'raiseLabel',
  allin: 'allinLabel',
};

/** Dashes used as punctuation are against the copy rule; hyphens inside words are fine. */
const BAD_DASH = /[–—]|--/;

type Issues = ValidationIssue[];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** The id a chart must carry, built from its own fields. Keeps ids stable across conversions. */
export function expectedVsRaiseId(chart: Pick<VsRaiseChart, 'format' | 'heroSeat' | 'villainSeat' | 'situation' | 'openSizeBb'>): string {
  return `cash-100bb-${chart.format}-${chart.heroSeat}-vs-${chart.villainSeat}-${chart.situation}-${chart.openSizeBb}`;
}

/** The actions a situation offers, in display order. */
export function actionsForSituation(situation: VsRaiseSituation): readonly VsRaiseAction[] {
  return SITUATION_ACTIONS[situation];
}

// ---------------------------------------------------------------------------
// Dataset and provenance
// ---------------------------------------------------------------------------

function validateProvenance(dataset: VsRaiseDataset, errors: Issues): void {
  const path = 'source.provenance';
  const p = dataset.source?.provenance;
  if (!isRecord(p)) {
    errors.push({ path, message: 'provenance is required' });
    return;
  }
  if (!isNonEmpty(p.engine)) errors.push({ path: `${path}.engine`, message: 'engine must be non-empty' });
  if (typeof p.engineCommit !== 'string' || !/^[0-9a-f]{40}$/.test(p.engineCommit)) {
    errors.push({ path: `${path}.engineCommit`, message: 'engineCommit must be a full 40-character commit hash' });
  }
  if (!isFiniteNumber(p.iterations) || p.iterations <= 0) {
    errors.push({ path: `${path}.iterations`, message: 'iterations must be a positive number' });
  }
  if (!isFiniteNumber(p.exploitabilityPctPot) || p.exploitabilityPctPot < 0) {
    errors.push({ path: `${path}.exploitabilityPctPot`, message: 'exploitabilityPctPot must be a non-negative number' });
  }
  if (!isRecord(p.dampedTable) || !isNonEmpty(p.dampedTable.version)) {
    errors.push({ path: `${path}.dampedTable.version`, message: 'the realization table version is required' });
  }
  if (!isRecord(p.closeMark) || p.closeMark.thresholdBb !== VS_RAISE_CLOSE_THRESHOLD_BB) {
    errors.push({ path: `${path}.closeMark.thresholdBb`, message: `the close threshold must be ${VS_RAISE_CLOSE_THRESHOLD_BB} bb` });
  }
  const file = p.exportFile;
  if (!isRecord(file) || !isNonEmpty(file.name) || !isNonEmpty(file.exportVersion) || typeof file.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(file.sha256)) {
    errors.push({ path: `${path}.exportFile`, message: 'exportFile needs a name, an exportVersion and a 64-character sha256' });
  }
}

function validateDatasetHeader(dataset: VsRaiseDataset, errors: Issues): void {
  if (dataset.schemaVersion !== 1) errors.push({ path: 'schemaVersion', message: 'schemaVersion must be 1' });
  if (dataset.kind !== 'vs-raise') errors.push({ path: 'kind', message: 'kind must be "vs-raise"' });
  if (dataset.gameType !== 'cash' && dataset.gameType !== 'mtt') errors.push({ path: 'gameType', message: 'gameType must be "cash" or "mtt"' });
  if (dataset.format !== '6max' && dataset.format !== '9max') errors.push({ path: 'format', message: 'format must be "6max" or "9max"' });
  if (!isFiniteNumber(dataset.openSizeBb) || dataset.openSizeBb <= 0) errors.push({ path: 'openSizeBb', message: 'openSizeBb must be positive' });
  if (!isRecord(dataset.rakeProfile) || !isNonEmpty(dataset.rakeProfile.label)) errors.push({ path: 'rakeProfile', message: 'rakeProfile needs a label' });
  if (!isRecord(dataset.source) || dataset.source.status !== 'solved' || !isNonEmpty(dataset.source.label)) {
    errors.push({ path: 'source', message: 'source must be solved and carry a label' });
    return;
  }
  validateProvenance(dataset, errors);
}

// ---------------------------------------------------------------------------
// One chart
// ---------------------------------------------------------------------------

/** Who acts before whom. Facing an open and facing the all-in, the villain opened first. */
function validateSeats(chart: VsRaiseChart, seats: readonly Seat[], path: string, errors: Issues): void {
  const hero = seats.indexOf(chart.heroSeat);
  const villain = seats.indexOf(chart.villainSeat);
  if (hero === -1 || villain === -1 || hero === villain) {
    errors.push({ path, message: `seats ${chart.heroSeat} and ${chart.villainSeat} are not two seats of ${chart.format}` });
    return;
  }
  const heroOpened = HERO_OPENED.includes(chart.situation);
  if (heroOpened ? villain <= hero : villain >= hero) {
    errors.push({ path, message: `in ${chart.situation} the opener must act before the other player` });
  }
  const opener = heroOpened ? chart.heroSeat : chart.villainSeat;
  if (chart.sizes?.openerSeat !== opener) {
    errors.push({ path: `${path}.sizes.openerSeat`, message: `openerSeat must be ${opener}` });
  }
}

function validateSizes(chart: VsRaiseChart, path: string, errors: Issues): void {
  const s = chart.sizes;
  if (!isRecord(s)) {
    errors.push({ path: `${path}.sizes`, message: 'sizes are required' });
    return;
  }
  for (const key of ['openToBb', 'facingToBb', 'heroInvestedBb', 'toCallBb', 'potBb', 'stackBb'] as const) {
    if (!isFiniteNumber(s[key]) || s[key] < 0) errors.push({ path: `${path}.sizes.${key}`, message: `${key} must be a number` });
  }
  if (Math.abs(s.facingToBb - s.heroInvestedBb - s.toCallBb) > 1e-9) {
    errors.push({ path: `${path}.sizes.toCallBb`, message: 'toCallBb must equal facingToBb minus heroInvestedBb' });
  }
  const allin = chart.situation === 'facing-4bet-allin';
  if (allin && (s.fourBetIsAllin !== true || s.fourBetToBb !== s.stackBb)) {
    errors.push({ path: `${path}.sizes.fourBetIsAllin`, message: 'facing the all-in, the four-bet is all-in for the stack' });
  }
  if (chart.situation === 'facing-4bet' && (s.fourBetIsAllin !== false || !isFiniteNumber(s.fourBetToBb) || s.fourBetToBb !== s.facingToBb || s.fourBetToBb >= s.stackBb)) {
    errors.push({ path: `${path}.sizes.fourBetToBb`, message: 'facing the sized four-bet, fourBetToBb is the bet faced, under the stack, and not all-in' });
  }
  if (chart.situation === 'facing-5bet-allin' && (s.fourBetIsAllin !== false || !isFiniteNumber(s.fourBetToBb) || s.facingToBb !== s.stackBb || s.heroInvestedBb !== s.fourBetToBb)) {
    errors.push({ path: `${path}.sizes.facingToBb`, message: 'facing the five-bet all-in, the hero made the sized four-bet and faces the whole stack' });
  }
  const canAllin = chart.actions?.includes('allin');
  if (canAllin !== (s.allinToBb === s.stackBb)) {
    errors.push({ path: `${path}.sizes.allinToBb`, message: 'allinToBb is the stack exactly when the chart offers an all-in' });
  }
  const canRaise = chart.actions?.includes('raise');
  if (canRaise !== isFiniteNumber(s.raiseToBb)) {
    errors.push({ path: `${path}.sizes.raiseToBb`, message: 'raiseToBb is set exactly when the chart offers a raise' });
  }
}

function validateActions(chart: VsRaiseChart, path: string, errors: Issues): boolean {
  const expected = actionsForSituation(chart.situation);
  if (!Array.isArray(chart.actions) || chart.actions.join(',') !== expected.join(',')) {
    errors.push({ path: `${path}.actions`, message: `actions must be ${expected.join(', ')}` });
    return false;
  }
  for (const action of expected) {
    const key = LABEL_KEY[action];
    if (key && !isNonEmpty(chart[key])) errors.push({ path: `${path}.${key}`, message: `${key} is required for ${action}` });
  }
  for (const action of VS_RAISE_ACTIONS.filter((a) => !expected.includes(a))) {
    const key = LABEL_KEY[action];
    if (key && chart[key] !== undefined) errors.push({ path: `${path}.${key}`, message: `${key} must be absent: ${action} is not offered` });
  }
  return true;
}

function validateStoredCell(hand: string, cell: VsRaiseCell, actions: readonly VsRaiseAction[], path: string, errors: Issues): void {
  const freqs = actions.map((action) => cell[action]);
  if (!freqs.every((f) => isFiniteNumber(f) && f >= 0 && f <= 100)) {
    errors.push({ path, message: `${hand} needs a share from 0 to 100 for each of ${actions.join(', ')}` });
    return;
  }
  const sum = (freqs as number[]).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 100) > CELL_SUM_TOLERANCE) errors.push({ path, message: `${hand} shares sum to ${sum.toFixed(2)}, not 100` });
  if (!isRecord(cell.ev) || !actions.every((action) => isFiniteNumber(cell.ev?.[action]))) {
    errors.push({ path: `${path}.ev`, message: `${hand} needs a value for each action` });
  }
  if (!isFiniteNumber(cell.gapBb) || cell.gapBb < 0) errors.push({ path: `${path}.gapBb`, message: `${hand} gapBb must be 0 or more` });
  else if (cell.close !== cell.gapBb < VS_RAISE_CLOSE_THRESHOLD_BB) errors.push({ path: `${path}.close`, message: `${hand} close must follow gapBb < ${VS_RAISE_CLOSE_THRESHOLD_BB}` });
  if (cell.best === null || !actions.includes(cell.best)) errors.push({ path: `${path}.best`, message: `${hand} best must be one of the chart's actions` });
}

function validateUnstoredCell(hand: string, cell: VsRaiseCell, actions: readonly VsRaiseAction[], path: string, errors: Issues): void {
  const allNull = actions.every((action) => cell[action] === null) && cell.ev === null && cell.gapBb === null && cell.best === null;
  if (!allNull || cell.close !== false || cell.heroWeight !== 0) {
    errors.push({ path, message: `${hand} is not in range, so it needs weight 0, null shares and values, and close false` });
  }
}

function validateCell(hand: string, cell: unknown, chart: VsRaiseChart, path: string, errors: Issues): void {
  if (!isRecord(cell)) {
    errors.push({ path, message: `${hand} must be an object` });
    return;
  }
  const c = cell as unknown as VsRaiseCell;
  errors.push(...evBbIssues(c.evBb, `${path}.evBb`, hand));
  if (typeof c.inRange !== 'boolean') errors.push({ path, message: `${hand} inRange must be true or false` });
  if (!isFiniteNumber(c.heroWeight) || c.heroWeight < 0 || c.heroWeight > 1) {
    errors.push({ path: `${path}.heroWeight`, message: `${hand} heroWeight must be between 0 and 1` });
  }
  const extra = VS_RAISE_ACTIONS.filter((action) => !chart.actions.includes(action) && action in c);
  if (extra.length > 0) errors.push({ path, message: `${hand} has shares for actions the chart does not offer: ${extra.join(', ')}` });
  if (chart.situation === 'facing-open' && (c.inRange !== true || c.heroWeight !== 1)) {
    errors.push({ path, message: `${hand} facing an open must be in range with weight 1` });
  }
  if (c.inRange) validateStoredCell(hand, c, chart.actions, path, errors);
  else validateUnstoredCell(hand, c, chart.actions, path, errors);
}

function validateHands(chart: VsRaiseChart, path: string, errors: Issues): boolean {
  if (!isRecord(chart.hands)) {
    errors.push({ path: `${path}.hands`, message: 'hands must be an object' });
    return false;
  }
  const keys = Object.keys(chart.hands);
  const unknown = keys.filter((key) => !ALL_CANONICAL_HANDS.includes(key));
  const missing = ALL_CANONICAL_HANDS.filter((key) => !(key in chart.hands));
  if (unknown.length > 0 || missing.length > 0 || keys.length !== 169) {
    errors.push({ path: `${path}.hands`, message: `need the 169 hand classes (missing ${missing.join(' ') || 'none'}, unknown ${unknown.join(' ') || 'none'})` });
    return false;
  }
  const before = errors.length;
  for (const hand of ALL_CANONICAL_HANDS) validateCell(hand, chart.hands[hand], chart, `${path}.hands.${hand}`, errors);
  return errors.length === before;
}

/** Totals over the hero's range (combos times weight), recomputed from the cells. */
export function recomputeTotals(chart: VsRaiseChart): { totals: Record<string, number>; combos: number; stored: number; close: number } {
  const sums: Record<string, number> = Object.fromEntries(chart.actions.map((a) => [a, 0]));
  let combos = 0;
  let stored = 0;
  let close = 0;
  for (const hand of ALL_CANONICAL_HANDS) {
    const cell = chart.hands[hand];
    if (cell.close) close += 1;
    if (!cell.inRange) continue;
    stored += 1;
    const w = getComboCount(hand) * cell.heroWeight;
    combos += w;
    for (const action of chart.actions) sums[action] += w * (cell[action] ?? 0);
  }
  const totals = Object.fromEntries(chart.actions.map((a) => [a, combos > 0 ? sums[a] / combos : 0]));
  return { totals, combos, stored, close };
}

function validateTotals(chart: VsRaiseChart, path: string, errors: Issues): void {
  const got = recomputeTotals(chart);
  for (const action of chart.actions) {
    const listed = chart.totals?.[action];
    if (!isFiniteNumber(listed) || Math.abs(listed - got.totals[action]) > TOTALS_TOLERANCE) {
      errors.push({ path: `${path}.totals.${action}`, message: `listed ${listed} differs from ${got.totals[action].toFixed(4)} recomputed from the cells` });
    }
  }
  if (!isRecord(chart.heroRange) || Math.abs(chart.heroRange.combos - got.combos) > COMBOS_TOLERANCE) {
    errors.push({ path: `${path}.heroRange.combos`, message: `listed ${chart.heroRange?.combos} differs from ${got.combos.toFixed(3)} recomputed from the weights` });
  } else if (chart.heroRange.classesStored !== got.stored) {
    errors.push({ path: `${path}.heroRange.classesStored`, message: `listed ${chart.heroRange.classesStored}, the cells have ${got.stored}` });
  }
  if (chart.closeHandClasses !== got.close) {
    errors.push({ path: `${path}.closeHandClasses`, message: `listed ${chart.closeHandClasses}, the cells have ${got.close}` });
  }
}

function validateAcesNeverFold(chart: VsRaiseChart, path: string, errors: Issues): void {
  const aces = chart.hands.AA;
  if (aces.inRange && (aces.fold ?? 0) >= NEVER_FOLDS_BELOW) {
    errors.push({ path: `${path}.hands.AA`, message: `AA folds ${aces.fold}% of the time` });
  }
}

function validateChart(raw: unknown, dataset: VsRaiseDataset, index: number, seen: Set<string>, errors: Issues): void {
  const path = `charts[${index}]`;
  if (!isRecord(raw)) {
    errors.push({ path, message: 'chart must be an object' });
    return;
  }
  const chart = raw as unknown as VsRaiseChart;
  if (!VS_RAISE_SITUATIONS.includes(chart.situation)) {
    errors.push({ path: `${path}.situation`, message: `unknown situation "${String(chart.situation)}"` });
    return;
  }
  if (chart.format !== dataset.format) errors.push({ path: `${path}.format`, message: 'format must match the dataset' });
  if (chart.openSizeBb !== dataset.openSizeBb) errors.push({ path: `${path}.openSizeBb`, message: 'openSizeBb must match the dataset' });
  if (chart.id !== expectedVsRaiseId(chart)) errors.push({ path: `${path}.id`, message: `id must be ${expectedVsRaiseId(chart)}` });
  if (seen.has(chart.id)) errors.push({ path: `${path}.id`, message: `duplicate id ${chart.id}` });
  seen.add(chart.id);
  if (!isNonEmpty(chart.summaryNote)) errors.push({ path: `${path}.summaryNote`, message: 'summaryNote must be non-empty' });
  validateSeats(chart, getSeatsForFormat(dataset.format), path, errors);
  if (!validateActions(chart, path, errors)) return;
  validateSizes(chart, path, errors);
  if (!validateHands(chart, path, errors)) return;
  validateTotals(chart, path, errors);
  validateAcesNeverFold(chart, path, errors);
}

/** Checks a parsed vs-raise chart file. */
export function validateVsRaiseDataset(input: unknown): ValidationResult {
  if (!isRecord(input)) return { valid: false, errors: [{ path: '$', message: 'dataset must be an object' }] };
  const dataset = input as unknown as VsRaiseDataset;
  const errors: Issues = [];
  validateDatasetHeader(dataset, errors);
  if (!Array.isArray(dataset.charts) || dataset.charts.length === 0) {
    errors.push({ path: 'charts', message: 'charts must be a non-empty array' });
    return { valid: false, errors };
  }
  const seen = new Set<string>();
  dataset.charts.forEach((chart, i) => validateChart(chart, dataset, i, seen, errors));
  return { valid: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// Status file
// ---------------------------------------------------------------------------

function validateNoteTexts(texts: unknown, errors: Issues): void {
  if (!isRecord(texts)) {
    errors.push({ path: 'noteTexts', message: 'noteTexts must be an object' });
    return;
  }
  for (const [key, text] of Object.entries(texts)) {
    if (!isNonEmpty(text)) errors.push({ path: `noteTexts.${key}`, message: 'note text must be non-empty' });
    else if (BAD_DASH.test(text)) errors.push({ path: `noteTexts.${key}`, message: 'note text uses a dash as punctuation (copy rule)' });
  }
}

function validateChartStatus(id: string, entry: unknown, texts: Record<string, unknown>, errors: Issues): void {
  const path = `charts.${id}`;
  if (!isRecord(entry) || typeof entry.ready !== 'boolean' || !Array.isArray(entry.notes)) {
    errors.push({ path, message: 'needs ready (true or false) and notes (a list of note keys)' });
    return;
  }
  const notes = entry.notes as unknown[];
  for (const key of notes) {
    if (typeof key !== 'string' || !(key in texts)) errors.push({ path: `${path}.notes`, message: `unknown note key "${String(key)}"` });
  }
  if (new Set(notes).size !== notes.length) errors.push({ path: `${path}.notes`, message: 'a note key is listed twice' });
  const mark = (entry as { reviewMark?: unknown }).reviewMark;
  if (mark !== undefined && mark !== 'in-review') errors.push({ path: `${path}.reviewMark`, message: 'reviewMark can only be "in-review"' });
  if (mark !== undefined && !entry.ready) errors.push({ path: `${path}.reviewMark`, message: 'a held chart cannot carry a review mark' });
  const held = (entry as { heldNote?: unknown }).heldNote;
  if (held === undefined) return;
  if (typeof held !== 'string' || !(held in texts)) errors.push({ path: `${path}.heldNote`, message: `unknown note key "${String(held)}"` });
  else if (entry.ready) errors.push({ path: `${path}.heldNote`, message: 'a ready chart cannot have a held note' });
}

/** Checks the hand-edited status file against the chart file: one entry per chart, known note keys. */
export function validateVsRaiseStatus(input: unknown, dataset: Pick<VsRaiseDataset, 'charts'>): ValidationResult {
  if (!isRecord(input)) return { valid: false, errors: [{ path: '$', message: 'status file must be an object' }] };
  const status = input as unknown as VsRaiseStatusFile;
  const errors: Issues = [];
  if (status.statusVersion !== 1) errors.push({ path: 'statusVersion', message: 'statusVersion must be 1' });
  validateNoteTexts(status.noteTexts, errors);
  if (!isRecord(status.charts)) {
    errors.push({ path: 'charts', message: 'charts must be an object keyed by chart id' });
    return { valid: false, errors };
  }
  const ids = new Set(dataset.charts.map((chart) => chart.id));
  for (const id of ids) if (!(id in status.charts)) errors.push({ path: `charts.${id}`, message: 'chart has no status entry' });
  for (const [id, entry] of Object.entries(status.charts)) {
    if (!ids.has(id)) errors.push({ path: `charts.${id}`, message: 'status entry for a chart that is not in the data file' });
    else validateChartStatus(id, entry, isRecord(status.noteTexts) ? status.noteTexts : {}, errors);
  }
  return { valid: errors.length === 0, errors };
}

/** The release gate's extra rule: at least one chart is ready, and every ready chart has a note. */
export function validateVsRaiseRelease(status: VsRaiseStatusFile): ValidationResult {
  const errors: Issues = [];
  const entries = Object.entries(status.charts ?? {});
  if (!entries.some(([, entry]) => entry.ready)) errors.push({ path: 'charts', message: 'no chart is ready' });
  for (const [id, entry] of entries) {
    if (entry.ready && entry.notes.length === 0) errors.push({ path: `charts.${id}.notes`, message: 'a ready chart needs at least the general note' });
    if (!entry.ready && !entry.heldNote) errors.push({ path: `charts.${id}.heldNote`, message: 'a held chart needs a held note that says why' });
  }
  return { valid: errors.length === 0, errors };
}
