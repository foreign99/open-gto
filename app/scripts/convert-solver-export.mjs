// Turns a solver export file into the app's chart data and validates it.
//
// Usage (from app/):
//   node scripts/convert-solver-export.mjs --in <export.json> --out src/data/preflop/cash-6max-100bb.json \
//     [--sha256 <hash of the export file>]
//
// The export is the file written by the solver fork's export-open-charts script (six-player:
// cash-6max-100bb.json; the nine-player export has the same shape). Every raise, call, fold
// and allin value passes through unchanged. The step keeps the solver's provenance, drops
// keys the app does not know, checks that each hand's close flag follows its EV gap, refuses
// local file paths and cut-off text in any string, and runs the app's own validator.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePreflopDataset } from '../../schema/validate-preflop.ts';

const DATASET_KEYS = ['schemaVersion', 'gameType', 'format', 'stackBb', 'anteBb', 'rakeProfile'];
const CHART_KEYS = [
  'id',
  'format',
  'heroSeat',
  'villainSeat',
  'situation',
  'openSizeBb',
  'raiseLabel',
  'allinLabel',
  'isReusedApproximation',
  'summaryNote',
  'limitsNote',
  'namedNote',
  'provenance',
];
const HAND_KEYS = ['raise', 'allin', 'call', 'fold', 'evGapBb', 'close'];

const DRIVE_PATH = /\b[A-Za-z]:[\\/]/;
const CUT_OFF_TEXT = /undefin/i;

export function sha256Hex(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function pick(source, keys) {
  const picked = {};
  for (const key of keys) {
    if (source[key] !== undefined) picked[key] = source[key];
  }
  return picked;
}

/** Every string in the value that holds a local drive path or the cut-off word "undefined". */
export function findBadStrings(value, at = '$') {
  if (typeof value === 'string') {
    if (DRIVE_PATH.test(value)) return [`${at}: local file path`];
    if (CUT_OFF_TEXT.test(value)) return [`${at}: cut-off text "undefined"`];
    return [];
  }
  if (Array.isArray(value)) return value.flatMap((item, i) => findBadStrings(item, `${at}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) => findBadStrings(item, `${at}.${key}`));
  }
  return [];
}

function convertChart(chart) {
  return {
    ...pick(chart, CHART_KEYS),
    hands: Object.fromEntries(
      Object.entries(chart.hands ?? {}).map(([hand, cell]) => [hand, pick(cell, HAND_KEYS)]),
    ),
  };
}

function convertSource(source) {
  // clearedDate is unused since schema version 3.
  const { status, label, provenance } = source ?? {};
  return provenance === undefined ? { status, label } : { status, label, provenance };
}

function failWith(problems) {
  throw new Error(`Solver export refused:\n${problems.map((line) => `  - ${line}`).join('\n')}`);
}

/**
 * The app's dataset for a parsed solver export. Throws an Error that lists every problem
 * when the export is not fit to ship.
 */
export function convertSolverExport(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.charts)) {
    failWith(['the input is not a chart export (no charts array)']);
  }
  const dataset = {
    ...pick(input, DATASET_KEYS),
    source: convertSource(input.source),
    isDevPlaceholder: input.isDevPlaceholder,
    charts: input.charts.map(convertChart),
  };
  const bad = findBadStrings(dataset);
  if (bad.length > 0) failWith(bad);
  const result = validatePreflopDataset(dataset);
  if (!result.valid) failWith(result.errors.map((issue) => `${issue.path}: ${issue.message}`));
  return dataset;
}

export function datasetToText(dataset) {
  return `${JSON.stringify(dataset, null, 2)}\n`;
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i];
    if (!flag?.startsWith('--') || argv[i + 1] === undefined) {
      throw new Error(`Unexpected argument "${flag}". Flags: --in, --out, --sha256.`);
    }
    args[flag.slice(2)] = argv[i + 1];
  }
  return args;
}

export function convertFile({ in: inPath, out: outPath, sha256 }) {
  if (!inPath || !outPath) throw new Error('Usage: --in <export.json> --out <app data file> [--sha256 <hash>]');
  const bytes = fs.readFileSync(inPath);
  const actual = sha256Hex(bytes);
  if (sha256 && sha256.toLowerCase() !== actual) {
    throw new Error(`The export file has sha256 ${actual}, not the expected ${sha256}. Nothing was written.`);
  }
  const dataset = convertSolverExport(JSON.parse(bytes.toString('utf8')));
  fs.writeFileSync(outPath, datasetToText(dataset));
  return { dataset, sha256: actual };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const { dataset, sha256 } = convertFile(parseArgs(process.argv.slice(2)));
    console.log(`[OK] ${dataset.charts.length} charts written (input sha256 ${sha256})`);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
