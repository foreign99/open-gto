import {
  ALL_CANONICAL_HANDS,
  getSeatsForFormat,
  type HandFrequencies,
  type PreflopChart,
  type PreflopDataset,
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

  const total = raise + allin + call + fold;
  if (Math.abs(total - 100) > SUM_TOLERANCE) {
    errors.push({
      path,
      message: `Hand "${handKey}" frequencies sum to ${total.toFixed(2)}% (must equal 100%)`,
    });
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

  for (const canonical of ALL_CANONICAL_HANDS) {
    if (!(canonical in chart.hands)) {
      errors.push({
        path: `${chartPath}.hands.${canonical}`,
        message: `Missing canonical hand "${canonical}"`,
      });
      continue;
    }
    validateHand(canonical, chart.hands[canonical], `${chartPath}.hands.${canonical}`, errors);
  }
}

export function validatePreflopDataset(input: unknown): ValidationResult {
  const errors: ValidationIssue[] = [];
  if (!isRecord(input)) {
    return { valid: false, errors: [{ path: '$', message: 'Dataset root must be an object' }] };
  }

  const dataset = input as unknown as PreflopDataset;
  if (dataset.schemaVersion !== 2) {
    errors.push({ path: 'schemaVersion', message: 'schemaVersion must be 2' });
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
  } else if (dataset.isDevPlaceholder && dataset.source.status !== 'dev-placeholder') {
    errors.push({
      path: 'source.status',
      message: 'Dev placeholder datasets must set source.status to "dev-placeholder"',
    });
  }

  if (!Array.isArray(dataset.charts) || dataset.charts.length === 0) {
    errors.push({ path: 'charts', message: 'charts must be a non-empty array' });
    return { valid: false, errors };
  }

  const seenIds = new Set<string>();
  for (let i = 0; i < dataset.charts.length; i++) {
    validateChart(dataset.charts[i], dataset.format, i, seenIds, errors);
  }

  return { valid: errors.length === 0, errors };
}
