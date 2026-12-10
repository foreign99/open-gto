// Turns the solver's facing-a-raise export into the app's chart data and validates it.
//
// Usage (from app/):
//   node scripts/convert-vs-raise.mjs --in <cash-6max-100bb-vs-raise-2.5.json> \
//     [--sha256 <hash of the export file>] [--verdicts <verdicts.json>] [--out-dir src/data/vs-raise]
//
// Writes two files into the output folder:
//   <name>.json         the chart data. Rewritten on every run; every share, weight, value and
//                       gap passes through unchanged.
//   <name>.status.json  note texts and the ready flag of every chart. Edited by hand and never
//                       overwritten: it is only created, from the export's draft notes and the
//                       verdicts file, when it does not exist yet. On later runs it is checked
//                       against the new chart data instead.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateVsRaiseDataset, validateVsRaiseStatus } from '../../schema/validate-vs-raise.ts';
import { datasetToText, findBadStrings, sha256Hex } from './convert-solver-export.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_OUT_DIR = path.resolve(__dirname, '../src/data/vs-raise');

const DATASET_KEYS = ['gameType', 'format', 'stackBb', 'anteBb', 'rakeProfile'];
const CHART_KEYS = [
  'id',
  'format',
  'heroSeat',
  'villainSeat',
  'situation',
  'openSizeBb',
  'sizes',
  'actions',
  'callLabel',
  'raiseLabel',
  'allinLabel',
  'summaryNote',
  'reach',
  'heroRange',
  'totals',
  'closeHandClasses',
  'engineNode',
];
const CELL_KEYS = ['inRange', 'heroWeight', 'fold', 'call', 'raise', 'allin', 'ev', 'gapBb', 'best', 'close'];

/** The named note the data review suggested for the two facing-the-all-in charts with a hole. */
const NEAR_BREAK_EVEN_NOTE =
  'QQ, JJ, TT and AKo are all within half a big blind of breaking even here, so the order between them is noise.';

function pick(source, keys) {
  const picked = {};
  for (const key of keys) {
    if (source[key] !== undefined) picked[key] = source[key];
  }
  return picked;
}

function failWith(problems) {
  throw new Error(`Facing-a-raise export refused:\n${problems.map((line) => `  - ${line}`).join('\n')}`);
}

function convertChart(chart) {
  return {
    ...pick(chart, CHART_KEYS),
    hands: Object.fromEntries(Object.entries(chart.hands ?? {}).map(([hand, cell]) => [hand, pick(cell, CELL_KEYS)])),
  };
}

/**
 * The app's chart data for a parsed export. `file` names the export and gives its sha256, which
 * is kept in the provenance. Throws an Error listing every problem when the export is not fit.
 */
export function convertVsRaiseExport(input, file) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.charts)) failWith(['the input is not a chart export (no charts array)']);
  const provenance = input.source?.provenance ?? {};
  const dataset = {
    schemaVersion: 1,
    kind: 'vs-raise',
    ...pick(input, DATASET_KEYS),
    openSizeBb: provenance.params?.open,
    source: {
      status: input.source?.status,
      label: input.source?.label,
      provenance: { ...provenance, exportFile: { name: file.name, sha256: file.sha256, exportVersion: input.exportVersion } },
    },
    charts: input.charts.map(convertChart),
  };
  const bad = findBadStrings(dataset);
  if (bad.length > 0) failWith(bad);
  const result = validateVsRaiseDataset(dataset);
  if (!result.valid) failWith(result.errors.map((issue) => `${issue.path}: ${issue.message}`));
  return dataset;
}

/** `facing-open:HJ-vs-UTG` from the verdicts file, as the chart id it names. */
function idFromVerdictKey(key, dataset) {
  const [situation, pair] = key.split(':');
  return `cash-${dataset.stackBb}bb-${dataset.format}-${pair}-${situation}-${dataset.openSizeBb}`;
}

function reasonsById(verdicts, dataset) {
  const map = new Map();
  for (const row of verdicts?.rows ?? []) map.set(idFromVerdictKey(row.key, dataset), row.reasons ?? []);
  return map;
}

function seedNotes(chart, reasons) {
  const notes = ['general'];
  if (chart.situation !== 'facing-open') notes.push('allinFourBet');
  if (reasons.some((reason) => reason.startsWith('unstable near-equal hands'))) notes.push('nearEqual');
  if (chart.situation === 'facing-4bet-allin' && reasons.some((reason) => reason.startsWith('hole:'))) notes.push('nearBreakEven');
  return notes;
}

/**
 * The first status file for a converted dataset: the export's draft notes, every facing-open and
 * facing-3bet chart ready, every facing-the-all-in chart held back (the v1 decision).
 */
export function seedVsRaiseStatus(input, dataset, dataFile, verdicts) {
  const notes = input.notes ?? {};
  const reasons = reasonsById(verdicts, dataset);
  return {
    statusVersion: 1,
    dataFile,
    reviewState: notes.status ?? 'draft',
    noteTexts: {
      general: notes.general,
      allinFourBet: notes.allinFourBet,
      nearEqual: notes.nearEqual,
      nearBreakEven: NEAR_BREAK_EVEN_NOTE,
    },
    charts: Object.fromEntries(
      dataset.charts.map((chart) => [
        chart.id,
        { ready: chart.situation !== 'facing-4bet-allin', notes: seedNotes(chart, reasons.get(chart.id) ?? []) },
      ]),
    ),
  };
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i];
    if (!flag?.startsWith('--') || argv[i + 1] === undefined) {
      throw new Error(`Unexpected argument "${flag}". Flags: --in, --sha256, --verdicts, --out-dir.`);
    }
    args[flag.slice(2)] = argv[i + 1];
  }
  return args;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** Converts the export, writes the data file, and creates or checks the status file. */
export function convertVsRaiseFile({ in: inPath, sha256, verdicts, 'out-dir': outDir = DEFAULT_OUT_DIR }) {
  if (!inPath) throw new Error('Usage: --in <export.json> [--sha256 <hash>] [--verdicts <verdicts.json>] [--out-dir <folder>]');
  const bytes = fs.readFileSync(inPath);
  const actual = sha256Hex(bytes);
  if (sha256 && sha256.toLowerCase() !== actual) {
    throw new Error(`The export file has sha256 ${actual}, not the expected ${sha256}. Nothing was written.`);
  }
  const input = JSON.parse(bytes.toString('utf8'));
  const name = path.basename(inPath);
  const dataset = convertVsRaiseExport(input, { name, sha256: actual });
  const statusPath = path.join(outDir, name.replace(/\.json$/, '.status.json'));
  const created = !fs.existsSync(statusPath);
  const status = created ? seedVsRaiseStatus(input, dataset, name, verdicts ? readJson(verdicts) : undefined) : readJson(statusPath);
  const check = validateVsRaiseStatus(status, dataset);
  if (!check.valid) failWith(check.errors.map((issue) => `${path.basename(statusPath)} ${issue.path}: ${issue.message}`));
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name), datasetToText(dataset));
  if (created) fs.writeFileSync(statusPath, datasetToText(status));
  return { dataset, status, sha256: actual, statusCreated: created };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const { dataset, status, sha256, statusCreated } = convertVsRaiseFile(parseArgs(process.argv.slice(2)));
    const ready = Object.values(status.charts).filter((entry) => entry.ready).length;
    console.log(`[OK] ${dataset.charts.length} charts written, ${ready} ready (input sha256 ${sha256}); status file ${statusCreated ? 'created' : 'kept and checked'}`);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
