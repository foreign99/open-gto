import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkBasicsFiles } from '../../schema/validate-lesson.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// An optional first argument names another folder (the tests use it).
const basicsDir = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(__dirname, '../src/content/basics');
const label = process.argv[2] ? basicsDir : 'src/content/basics';

function readFolder(dir) {
  const files = {};
  for (const name of fs.readdirSync(dir)) {
    if (name.endsWith('.json')) files[name] = fs.readFileSync(path.join(dir, name), 'utf8');
  }
  return files;
}

if (!fs.existsSync(basicsDir)) {
  console.error(`Lesson folder not found: ${basicsDir}`);
  process.exit(1);
}

const files = readFolder(basicsDir);
const issues = checkBasicsFiles(files);

const failing = [...new Set(issues.map((issue) => issue.file))];
for (const file of failing) {
  const own = issues.filter((issue) => issue.file === file);
  console.error(`[FAIL] ${label}/${file}: ${own.length} problem(s)`);
  for (const issue of own) console.error(`  - ${issue.path}: ${issue.message}`);
}

const lessonCount = Object.keys(files).filter((name) => name !== 'index.json').length;
if (failing.length > 0) process.exit(1);
console.log(`[OK]   ${label}: ${lessonCount} lesson file(s) and index.json verified`);
