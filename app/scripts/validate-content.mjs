import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_OPEN_SIZE_BB } from '../../schema/preflop.types.ts';
import { checkBasicsFiles, listKeyAnswers } from '../../schema/validate-lesson.ts';
import { validateWhatsNext } from '../../schema/validate-whats-next.ts';
import { validateWorkDone } from '../../schema/validate-work-done.ts';
import { validateSpots } from '../../schema/validate-spots.ts';
import { validateVsRaiseDataset, validateVsRaiseRelease, validateVsRaiseStatus } from '../../schema/validate-vs-raise.ts';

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
const vsRaiseDir = path.resolve(__dirname, '../src/data/vs-raise');
const spotsFile = path.resolve(__dirname, '../src/content/spots/common-spots.json');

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

/**
 * The facing-a-raise charts: each status file and the data file it names. Both are checked in
 * every mode; the release gate also needs at least one ready chart and a note on each ready one.
 * Returns the problems as lines, plus a summary for each passing set.
 */
function checkVsRaise() {
  const problems = [];
  const passed = [];
  if (!fs.existsSync(vsRaiseDir)) return { problems: ['src/data/vs-raise is missing'], passed };
  for (const name of fs.readdirSync(vsRaiseDir).filter((file) => file.endsWith('.status.json'))) {
    const status = JSON.parse(fs.readFileSync(path.join(vsRaiseDir, name), 'utf8'));
    const dataPath = path.join(vsRaiseDir, String(status.dataFile));
    if (!fs.existsSync(dataPath)) {
      problems.push(`${name}: data file ${status.dataFile} not found`);
      continue;
    }
    const dataset = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
    const results = [
      [status.dataFile, validateVsRaiseDataset(dataset)],
      [name, validateVsRaiseStatus(status, dataset)],
      ...(readyOnly ? [[`${name} (release)`, validateVsRaiseRelease(status)]] : []),
    ];
    const failed = results.flatMap(([file, result]) => result.errors.map((issue) => `${file} ${issue.path}: ${issue.message}`));
    problems.push(...failed);
    if (failed.length > 0) continue;
    const ready = Object.values(status.charts).filter((entry) => entry.ready).length;
    passed.push(`${status.dataFile}: ${dataset.charts.length} charts, ${ready} ready`);
  }
  return { problems, passed };
}

/** The common spots file: every problem as a line, plus a summary when it passes. */
function checkSpots() {
  if (!fs.existsSync(spotsFile)) return { problems: ['src/content/spots/common-spots.json is missing'], passed: [] };
  let data;
  try {
    data = JSON.parse(fs.readFileSync(spotsFile, 'utf8'));
  } catch (error) {
    return { problems: [`common-spots.json is not valid JSON: ${error.message}`], passed: [] };
  }
  const problems = validateSpots(data, { readyOnly }).map((issue) => `${issue.path}: ${issue.message}`);
  const spotCount = Array.isArray(data.spots) ? data.spots.length : 0;
  return { problems, passed: [`common-spots.json: ${spotCount} spots verified${readyOnly ? ' (release gate)' : ''}`] };
}

/** The What's next page: every problem as a line, plus a summary when it passes. */
function checkWhatsNext() {
  const file = path.resolve(__dirname, '../src/content/whats-next.json');
  if (!fs.existsSync(file)) return { problems: ['src/content/whats-next.json is missing'], passed: [] };
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return { problems: [`whats-next.json is not valid JSON: ${error.message}`], passed: [] };
  }
  const problems = validateWhatsNext(data).map((issue) => `${issue.path}: ${issue.message}`);
  const itemCount = Array.isArray(data.groups) ? data.groups.reduce((sum, group) => sum + (group?.items?.length ?? 0), 0) : 0;
  return { problems, passed: [`whats-next.json: ${itemCount} items verified`] };
}

/** The work-done page: every problem as a line, plus a summary when it passes. */
function checkWorkDone() {
  const file = path.resolve(__dirname, '../src/content/work-done.json');
  if (!fs.existsSync(file)) return { problems: ['src/content/work-done.json is missing'], passed: [] };
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return { problems: [`work-done.json is not valid JSON: ${error.message}`], passed: [] };
  }
  const problems = validateWorkDone(data).map((issue) => `${issue.path}: ${issue.message}`);
  const figureCount = Array.isArray(data.blocks) ? data.blocks.reduce((sum, block) => sum + (block?.figures?.length ?? 0), 0) : 0;
  return { problems, passed: [`work-done.json: ${figureCount} figures verified`] };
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

const vsRaise = checkVsRaise();
if (vsRaise.problems.length > 0) {
  console.error(`[FAIL] src/data/vs-raise: ${vsRaise.problems.length} problem(s)`);
  for (const line of vsRaise.problems.slice(0, 40)) console.error(`  - ${line}`);
}

const spots = checkSpots();
if (spots.problems.length > 0) {
  console.error(`[FAIL] src/content/spots: ${spots.problems.length} problem(s)`);
  for (const line of spots.problems.slice(0, 60)) console.error(`  - ${line}`);
}

const whatsNext = checkWhatsNext();
if (whatsNext.problems.length > 0) {
  console.error(`[FAIL] src/content/whats-next.json: ${whatsNext.problems.length} problem(s)`);
  for (const line of whatsNext.problems) console.error(`  - ${line}`);
}

const workDone = checkWorkDone();
if (workDone.problems.length > 0) {
  console.error(`[FAIL] src/content/work-done.json: ${workDone.problems.length} problem(s)`);
  for (const line of workDone.problems) console.error(`  - ${line}`);
}

const lessonCount = Object.keys(files).filter((name) => name !== 'index.json').length;
if (showKeys) printKeys(files);
if (failing.length > 0 || vsRaise.problems.length > 0 || spots.problems.length > 0 || whatsNext.problems.length > 0 || workDone.problems.length > 0) process.exit(1);
for (const line of whatsNext.passed) console.log(`[OK]   src/content/${line}`);
for (const line of workDone.passed) console.log(`[OK]   src/content/${line}`);
for (const line of spots.passed) console.log(`[OK]   src/content/spots/${line}`);
for (const line of vsRaise.passed) console.log(`[OK]   src/data/vs-raise/${line}`);
const note = charts.skipped.length > 0 ? ` (chart hand counts skipped for placeholder charts: ${charts.skipped.join(', ')})` : '';
console.log(`[OK]   ${label}: ${lessonCount} lesson file(s) and index.json verified${readyOnly ? ' (release gate: every kind is ready)' : ''}${note}`);
