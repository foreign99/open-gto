import {
  ALL_CANONICAL_HANDS,
  CLOSE_MARK_THRESHOLD_BB,
  getComboCount,
  getSeatsForFormat,
  OPEN_SIZES_BB,
  OPENING_SEATS_6MAX,
  type ChartCloseMark,
  type HandFrequencies,
  type PreflopChart,
  type PreflopDataset,
  type ProvenanceCheck,
  type RangeProvenance,
  type Seat,
  type Situation,
  type StackDepthBb,
  type TableFormat,
} from './preflop.types.ts';

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
}

const SUM_TOLERANCE = 0.01;
const CANONICAL_HAND_SET = new Set<string>(ALL_CANONICAL_HANDS);
const VALID_SITUATIONS = new Set<Situation>(['open', 'facing-open', 'facing-3bet']);
const VALID_STACKS = new Set<StackDepthBb>([20, 40, 60, 100]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidPercent(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}

function validateHand(
  handKey: string,
  entry: unknown,
  path: string,
  errors: ValidationIssue[],
  situation?: string,
): void {
  if (!isRecord(entry)) {
    errors.push({ path, message: `Hand "${handKey}" must be an object` });
    return;
  }

  const { raise, allin = 0, call, fold } = entry as Partial<HandFrequencies>;
  if (
    !isValidPercent(raise) ||
    !isValidPercent(allin) ||
    !isValidPercent(call) ||
    !isValidPercent(fold)
  ) {
    errors.push({
      path,
      message: `Hand "${handKey}" must have finite raise, allin, call, fold values between 0 and 100`,
    });
    return;
  }

  if (situation === 'open' && call > 0) {
    errors.push({
      path,
      message: `Hand "${handKey}" has a call share in an opening chart (opening charts are raise or fold)`,
    });
  }

  const total = raise + allin + call + fold;
  if (Math.abs(total - 100) > SUM_TOLERANCE) {
    errors.push({
      path,
      message: `Hand "${handKey}" frequencies sum to ${total.toFixed(2)}% (must equal 100%)`,
    });
  }
  validateHandValue(handKey, entry, path, errors);
}

/** `evBb`, when present, is null or an object whose values are each a finite number or null. */
export function evBbIssues(value: unknown, path: string, label: string): ValidationIssue[] {
  if (value === undefined || value === null) return [];
  if (typeof value !== 'object' || Array.isArray(value)) {
    return [{ path, message: `${label} evBb must be an object or null` }];
  }
  return Object.entries(value)
    .filter(([, v]) => v !== null && !(typeof v === 'number' && Number.isFinite(v)))
    .map(([action]) => ({ path: `${path}.${action}`, message: `${label} evBb ${action} must be a finite number or null` }));
}

/** `evGapBb` is a finite number or null, `close` is a boolean, and a close hand has a gap. */
function validateHandValue(
  handKey: string,
  entry: Record<string, unknown>,
  path: string,
  errors: ValidationIssue[],
): void {
  const { evGapBb, close } = entry;
  errors.push(...evBbIssues(entry.evBb, `${path}.evBb`, `Hand "${handKey}"`));
  if (evGapBb !== undefined && evGapBb !== null && !Number.isFinite(evGapBb)) {
    errors.push({ path: `${path}.evGapBb`, message: `Hand "${handKey}" evGapBb must be a finite number or null` });
  }
  if (close !== undefined && typeof close !== 'boolean') {
    errors.push({ path: `${path}.close`, message: `Hand "${handKey}" close must be true or false` });
  }
  if (close === true && (evGapBb === undefined || evGapBb === null)) {
    errors.push({ path, message: `Hand "${handKey}" is marked close but has no evGapBb` });
  }
}

function validateSeatOrder(
  chart: PreflopChart,
  seats: readonly Seat[],
  chartPath: string,
  errors: ValidationIssue[],
): void {
  const heroIdx = seats.indexOf(chart.heroSeat);
  if (heroIdx === -1) {
    errors.push({
      path: `${chartPath}.heroSeat`,
      message: `Invalid heroSeat "${chart.heroSeat}" for format "${chart.format}"`,
    });
    return;
  }

  if (chart.situation === 'open') {
    if (chart.villainSeat !== null) {
      errors.push({
        path: `${chartPath}.villainSeat`,
        message: 'Open charts must set villainSeat to null',
      });
    }
    if (chart.heroSeat === 'BB') {
      errors.push({
        path: `${chartPath}.heroSeat`,
        message: 'BB cannot have an RFI open chart',
      });
    }
    return;
  }

  if (chart.villainSeat === null) {
    errors.push({
      path: `${chartPath}.villainSeat`,
      message: `Situation "${chart.situation}" requires a villainSeat`,
    });
    return;
  }

  const villainIdx = seats.indexOf(chart.villainSeat);
  if (villainIdx === -1) {
    errors.push({
      path: `${chartPath}.villainSeat`,
      message: `Invalid villainSeat "${chart.villainSeat}" for format "${chart.format}"`,
    });
    return;
  }

  if (chart.situation === 'facing-open' && villainIdx >= heroIdx) {
    errors.push({
      path: `${chartPath}.villainSeat`,
      message: `In facing-open, villain (${chart.villainSeat}) must act before hero (${chart.heroSeat})`,
    });
  }

  if (chart.situation === 'facing-3bet' && villainIdx <= heroIdx) {
    errors.push({
      path: `${chartPath}.villainSeat`,
      message: `In facing-3bet, 3-bettor (${chart.villainSeat}) must act after opener (${chart.heroSeat})`,
    });
  }
}

function validateChart(
  rawChart: unknown,
  datasetFormat: TableFormat,
  index: number,
  seenIds: Set<string>,
  errors: ValidationIssue[],
  sourceThresholdBb?: unknown,
): void {
  const chartPath = `charts[${index}]`;
  if (!isRecord(rawChart)) {
    errors.push({ path: chartPath, message: 'Chart entry must be an object' });
    return;
  }

  const chart = rawChart as unknown as PreflopChart;
  if (typeof chart.id !== 'string' || chart.id.trim().length === 0) {
    errors.push({ path: `${chartPath}.id`, message: 'Chart id must be a non-empty string' });
  } else if (seenIds.has(chart.id)) {
    errors.push({ path: `${chartPath}.id`, message: `Duplicate chart id "${chart.id}"` });
  } else {
    seenIds.add(chart.id);
  }

  if (chart.format !== datasetFormat) {
    errors.push({
      path: `${chartPath}.format`,
      message: `Chart format "${chart.format}" does not match dataset format "${datasetFormat}"`,
    });
  }

  if (!VALID_SITUATIONS.has(chart.situation)) {
    errors.push({
      path: `${chartPath}.situation`,
      message: `Invalid situation "${String(chart.situation)}"`,
    });
  } else {
    validateSeatOrder(chart, getSeatsForFormat(datasetFormat), chartPath, errors);
  }

  if (
    typeof chart.openSizeBb !== 'number' ||
    !Number.isFinite(chart.openSizeBb) ||
    chart.openSizeBb <= 0 ||
    chart.openSizeBb > 10
  ) {
    errors.push({
      path: `${chartPath}.openSizeBb`,
      message: 'openSizeBb must be a finite number greater than 0 and at most 10',
    });
  }

  if (typeof chart.raiseLabel !== 'string' || chart.raiseLabel.trim().length === 0) {
    errors.push({ path: `${chartPath}.raiseLabel`, message: 'raiseLabel must be non-empty' });
  }

  if (typeof chart.summaryNote !== 'string' || chart.summaryNote.trim().length === 0) {
    errors.push({ path: `${chartPath}.summaryNote`, message: 'summaryNote must be non-empty' });
  }

  if (!isRecord(chart.hands)) {
    errors.push({ path: `${chartPath}.hands`, message: 'hands must be a 169-entry object' });
    return;
  }

  for (const key of Object.keys(chart.hands)) {
    if (!CANONICAL_HAND_SET.has(key)) {
      errors.push({
        path: `${chartPath}.hands.${key}`,
        message: `Unknown hand key "${key}"`,
      });
    }
  }

  validateChartNotes(chart, chartPath, errors);

  for (const canonical of ALL_CANONICAL_HANDS) {
    if (!(canonical in chart.hands)) {
      errors.push({
        path: `${chartPath}.hands.${canonical}`,
        message: `Missing canonical hand "${canonical}"`,
      });
      continue;
    }
    validateHand(
      canonical,
      chart.hands[canonical],
      `${chartPath}.hands.${canonical}`,
      errors,
      chart.situation,
    );
  }
  validateCloseMark(chart, chartPath, errors, sourceThresholdBb);
}

function validateChartNotes(chart: PreflopChart, chartPath: string, errors: ValidationIssue[]): void {
  for (const key of ['limitsNote', 'namedNote'] as const) {
    const note = chart[key];
    if (note !== undefined && (typeof note !== 'string' || note.trim().length === 0)) {
      errors.push({ path: `${chartPath}.${key}`, message: `${key} must be a non-empty string when present` });
    }
  }
}

/** True when the hand's own `close` flag matches its gap and the standard threshold. */
function matchesThreshold(hand: HandFrequencies): boolean {
  if (hand.evGapBb === null || hand.evGapBb === undefined) return hand.close === false;
  return hand.close === Math.abs(hand.evGapBb) < CLOSE_MARK_THRESHOLD_BB;
}

/** The threshold the dataset's own provenance says it used, or undefined when it has none. */
function sourceThresholdOf(dataset: PreflopDataset): unknown {
  const provenance = dataset.source?.provenance;
  return isRecord(provenance) && isRecord(provenance.closeMark) ? provenance.closeMark.thresholdBb : undefined;
}

function hasCloseData(hands: [string, HandFrequencies][]): boolean {
  return hands.some(([, hand]) => hand.close !== undefined || hand.evGapBb !== undefined);
}

/** The chart's closeMark record must exist and use the one standard threshold, like the dataset. */
function checkThresholds(
  mark: unknown,
  sourceThresholdBb: unknown,
  path: string,
  errors: ValidationIssue[],
): mark is ChartCloseMark {
  if (!isRecord(mark) || typeof mark.thresholdBb !== 'number') {
    errors.push({
      path,
      message: 'a chart with close flags or EV gaps needs provenance.closeMark with a thresholdBb',
    });
    return false;
  }
  if (sourceThresholdBb !== CLOSE_MARK_THRESHOLD_BB) {
    errors.push({
      path: 'source.provenance.closeMark.thresholdBb',
      message: `the dataset must record a close threshold of ${CLOSE_MARK_THRESHOLD_BB} bb`,
    });
  }
  if (mark.thresholdBb !== sourceThresholdBb || mark.thresholdBb !== CLOSE_MARK_THRESHOLD_BB) {
    errors.push({
      path: `${path}.thresholdBb`,
      message: `closeMark threshold ${mark.thresholdBb} bb must equal the dataset's and ${CLOSE_MARK_THRESHOLD_BB} bb`,
    });
  }
  return true;
}

/**
 * A chart that has any close flag or EV gap must carry its closeMark record, with the standard
 * threshold, and agree with it: every flag follows the threshold and the counts match. A chart
 * with no close data, in a dataset that does not claim a close mark (older files, placeholders),
 * is left alone. A dataset whose source records a close mark cannot have it stripped from a chart.
 */
function validateCloseMark(
  chart: PreflopChart,
  chartPath: string,
  errors: ValidationIssue[],
  sourceThresholdBb: unknown,
): void {
  const hands = Object.entries(chart.hands).filter(([key]) => CANONICAL_HAND_SET.has(key));
  const mark = chart.provenance?.closeMark;
  const path = `${chartPath}.provenance.closeMark`;
  if (mark === undefined && sourceThresholdBb === undefined && !hasCloseData(hands)) return;
  const hasRecord = checkThresholds(mark, sourceThresholdBb, path, errors);
  const off = hands.filter(([, hand]) => !matchesThreshold(hand));
  if (off.length > 0) {
    errors.push({
      path,
      message: `close flag does not follow the ${CLOSE_MARK_THRESHOLD_BB} bb threshold for ${off.map(([key]) => key).join(', ')}`,
    });
  }
  if (!hasRecord) return;
  const closeHands = hands.filter(([, hand]) => hand.close === true).map(([key]) => key);
  const combos = closeHands.reduce((sum, key) => sum + getComboCount(key), 0);
  if (mark.closeHandClasses !== closeHands.length || mark.closeCombos !== combos) {
    errors.push({
      path,
      message: `closeMark counts (${mark.closeHandClasses} classes, ${mark.closeCombos} combos) differ from the hands (${closeHands.length}, ${combos})`,
    });
  }
}

function validateProvenance(provenance: unknown, errors: ValidationIssue[]): void {
  const path = 'source.provenance';
  if (!isRecord(provenance)) {
    errors.push({ path, message: 'Solved datasets require source.provenance' });
    return;
  }
  const p = provenance as Partial<RangeProvenance>;
  for (const key of ['engine', 'engineCommit', 'solvedAt'] as const) {
    if (typeof p[key] !== 'string' || p[key].trim().length === 0) {
      errors.push({ path: `${path}.${key}`, message: `${key} must be a non-empty string` });
    }
  }
  if (!isRecord(p.params)) {
    errors.push({ path: `${path}.params`, message: 'params must be an object' });
  }
  if (typeof p.iterations !== 'number' || !Number.isFinite(p.iterations) || p.iterations <= 0) {
    errors.push({ path: `${path}.iterations`, message: 'iterations must be a positive number' });
  }
  if (
    typeof p.exploitabilityPctPot !== 'number' ||
    !Number.isFinite(p.exploitabilityPctPot) ||
    p.exploitabilityPctPot < 0
  ) {
    errors.push({
      path: `${path}.exploitabilityPctPot`,
      message: 'exploitabilityPctPot must be a non-negative number',
    });
  }
  if (p.realization !== 'flat' && p.realization !== 'calibrated') {
    errors.push({ path: `${path}.realization`, message: 'realization must be "flat" or "calibrated"' });
  }
  if (p.rake !== null) {
    const rake = p.rake as { percentage?: unknown; capBb?: unknown } | undefined;
    if (!isRecord(rake) || typeof rake.percentage !== 'number' || typeof rake.capBb !== 'number') {
      errors.push({ path: `${path}.rake`, message: 'rake must be null or { percentage, capBb }' });
    }
  }
  if (!Array.isArray(p.checks)) {
    errors.push({ path: `${path}.checks`, message: 'checks must be an array' });
    return;
  }
  p.checks.forEach((check: unknown, i: number) => {
    const c = check as Partial<ProvenanceCheck> | null;
    if (
      !isRecord(c) ||
      typeof c.name !== 'string' ||
      typeof c.passed !== 'boolean' ||
      typeof c.detail !== 'string'
    ) {
      errors.push({
        path: `${path}.checks[${i}]`,
        message: 'each check needs a string name, a boolean passed and a string detail',
      });
    }
  });
}

function validateSource(dataset: PreflopDataset, errors: ValidationIssue[]): void {
  const { status } = dataset.source;
  if (status !== 'dev-placeholder' && status !== 'solved') {
    errors.push({
      path: 'source.status',
      message: 'source.status must be "dev-placeholder" or "solved"',
    });
    return;
  }
  if (dataset.isDevPlaceholder && status !== 'dev-placeholder') {
    errors.push({
      path: 'source.status',
      message: 'Dev placeholder datasets must set source.status to "dev-placeholder"',
    });
  }
  if (!dataset.isDevPlaceholder && status !== 'solved') {
    errors.push({
      path: 'source.status',
      message: 'Datasets that are not placeholders must set source.status to "solved"',
    });
  }
  if (status === 'solved') validateProvenance(dataset.source.provenance, errors);
}

function validateReleaseOpeningCharts(charts: PreflopChart[], errors: ValidationIssue[]): void {
  const have = new Set(
    charts
      .filter((chart) => chart?.situation === 'open')
      .map((chart) => `${chart.heroSeat}@${chart.openSizeBb}`),
  );
  for (const seat of OPENING_SEATS_6MAX) {
    for (const size of OPEN_SIZES_BB) {
      if (!have.has(`${seat}@${size}`)) {
        errors.push({
          path: 'charts',
          message: `Missing opening chart for ${seat} at ${size}bb (15 expected: 5 seats x 3 sizes)`,
        });
      }
    }
  }
}

export function validatePreflopDataset(input: unknown): ValidationResult {
  const errors: ValidationIssue[] = [];
  if (!isRecord(input)) {
    return { valid: false, errors: [{ path: '$', message: 'Dataset root must be an object' }] };
  }

  const dataset = input as unknown as PreflopDataset;
  if (dataset.schemaVersion !== 3) {
    errors.push({ path: 'schemaVersion', message: 'schemaVersion must be 3' });
  }

  if (dataset.gameType !== 'cash' && dataset.gameType !== 'mtt') {
    errors.push({ path: 'gameType', message: 'gameType must be "cash" or "mtt"' });
  }

  if (dataset.format !== '6max' && dataset.format !== '9max') {
    errors.push({ path: 'format', message: 'format must be "6max" or "9max"' });
    return { valid: false, errors };
  }

  if (!VALID_STACKS.has(dataset.stackBb)) {
    errors.push({ path: 'stackBb', message: 'stackBb must be 20, 40, 60, or 100' });
  }

  if (typeof dataset.anteBb !== 'number' || !Number.isFinite(dataset.anteBb) || dataset.anteBb < 0) {
    errors.push({ path: 'anteBb', message: 'anteBb must be a non-negative finite number' });
  }

  if (typeof dataset.isDevPlaceholder !== 'boolean') {
    errors.push({ path: 'isDevPlaceholder', message: 'isDevPlaceholder must be boolean' });
  }

  if (!isRecord(dataset.rakeProfile) || typeof dataset.rakeProfile.label !== 'string') {
    errors.push({ path: 'rakeProfile', message: 'rakeProfile is required with a label' });
  } else if (dataset.gameType === 'mtt' && dataset.rakeProfile.percentage !== 0) {
    errors.push({
      path: 'rakeProfile.percentage',
      message: 'Tournament (MTT ChipEV) datasets must use 0% rake',
    });
  }

  if (!isRecord(dataset.source) || typeof dataset.source.label !== 'string') {
    errors.push({ path: 'source', message: 'source metadata is required' });
  } else {
    validateSource(dataset, errors);
  }

  if (!Array.isArray(dataset.charts) || dataset.charts.length === 0) {
    errors.push({ path: 'charts', message: 'charts must be a non-empty array' });
    return { valid: false, errors };
  }

  const seenIds = new Set<string>();
  for (let i = 0; i < dataset.charts.length; i++) {
    validateChart(dataset.charts[i], dataset.format, i, seenIds, errors, sourceThresholdOf(dataset));
  }

  if (dataset.gameType === 'cash' && dataset.format === '6max' && dataset.stackBb === 100) {
    validateReleaseOpeningCharts(dataset.charts, errors);
  }

  return { valid: errors.length === 0, errors };
}
