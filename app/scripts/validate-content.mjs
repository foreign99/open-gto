import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_OPEN_SIZE_BB } from '../../schema/preflop.types.ts';
import { checkBasicsFiles, listKeyAnswers } from '../../schema/validate-lesson.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// `--ready-only` is the release gate: it also refuses lessons that use a step or question kind
// the app cannot show yet. `--keys` lists every answer a person typed (a `key`), for the content
// review. An optional folder argument names another folder (the tests use it).
const args = process.argv.slice(2);
const readyOnly = args.includes('--ready-only');
const showKeys = args.includes('--keys');
const folderArg = args.find((arg) => !arg.startsWith('--'));
const basicsDir = folderArg ? path.resolve(folderArg) : path.resolve(__dirname, '../src/content/basics');
const label = folderArg ? basicsDir : 'src/content/basics';
const dataDir = path.resolve(__dirname, '../src/data/preflop');

function readFolder(dir) {
  const files = {};
  for (const name of fs.readdirSync(dir)) {
    if (name.endsWith('.json')) files[name] = fs.readFileSync(path.join(dir, name), 'utf8');
  }
  return files;
}

/**
 * The opening charts the lesson widgets draw, by table size. A placeholder chart is left out: its
 * numbers are invented, so counting hands on it would prove nothing. The check says so.
 */
function loadCharts() {
  const sets = { '6max': 'cash-6max-100bb.json', '9max': 'cash-9max-100bb.json' };
  const loaded = new Map();
  const skipped = [];
  for (const [format, file] of Object.entries(sets)) {
    const dataset = JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8'));
    if (dataset.isDevPlaceholder || dataset.source?.status === 'dev-placeholder') skipped.push(format);
    else loaded.set(format, dataset.charts);
  }
  const lookup = (format, seat) =>
    loaded
      .get(format)
      ?.find((chart) => chart.situation === 'open' && chart.heroSeat === seat && chart.openSizeBb === DEFAULT_OPEN_SIZE_BB)?.hands;
  return { lookup, skipped };
}

function printKeys(files) {
  const keys = listKeyAnswers(files);
  console.log(`\nHand-typed answers for the content review: ${keys.length}`);
  for (const key of keys) {
    console.log(`  ${key.file}  ${key.path}`);
    console.log(`    asks:   ${key.ask}`);
    console.log(`    answer: option ${key.number} of ${key.of}, "${key.option}"  (options: ${key.options.map((o) => `"${o}"`).join(', ')})`);
  }
}

if (!fs.existsSync(basicsDir)) {
  console.error(`Lesson folder not found: ${basicsDir}`);
  process.exit(1);
}

const files = readFolder(basicsDir);
const charts = loadCharts();
const issues = checkBasicsFiles(files, { readyOnly, charts: charts.lookup });

const failing = [...new Set(issues.map((issue) => issue.file))];
for (const file of failing) {
  const own = issues.filter((issue) => issue.file === file);
  console.error(`[FAIL] ${label}/${file}: ${own.length} problem(s)`);
  for (const issue of own) console.error(`  - ${issue.path}: ${issue.message}`);
}

const lessonCount = Object.keys(files).filter((name) => name !== 'index.json').length;
if (showKeys) printKeys(files);
if (failing.length > 0) process.exit(1);
const note = charts.skipped.length > 0 ? ` (chart hand counts skipped for placeholder charts: ${charts.skipped.join(', ')})` : '';
console.log(`[OK]   ${label}: ${lessonCount} lesson file(s) and index.json verified${readyOnly ? ' (release gate: every kind is ready)' : ''}${note}`);
