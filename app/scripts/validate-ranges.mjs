import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePreflopDataset } from '../../schema/validate-preflop.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../src/data/preflop');

if (!fs.existsSync(dataDir)) {
  console.error(`Preflop data directory not found: ${dataDir}`);
  process.exit(1);
}

const files = fs
  .readdirSync(dataDir)
  .filter((name) => name.endsWith('.json'))
  .sort();

if (files.length === 0) {
  console.error(`No preflop JSON files found in ${dataDir}`);
  process.exit(1);
}

let hasFailures = false;

for (const file of files) {
  const fullPath = path.join(dataDir, file);
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch (err) {
    console.error(`[FAIL] ${file}: Invalid JSON — ${err instanceof Error ? err.message : String(err)}`);
    hasFailures = true;
    continue;
  }

  const result = validatePreflopDataset(parsed);
  if (!result.valid) {
    hasFailures = true;
    console.error(`[FAIL] ${file}: ${result.errors.length} validation error(s)`);
    for (const issue of result.errors.slice(0, 20)) {
      console.error(`  - ${issue.path}: ${issue.message}`);
    }
    if (result.errors.length > 20) {
      console.error(`  ... and ${result.errors.length - 20} more error(s)`);
    }
  } else {
    const placeholderTag = parsed.isDevPlaceholder ? ' [DEV PLACEHOLDER]' : ' [CLEARED]';
    console.log(
      `[OK]   ${file}: ${parsed.charts.length} charts x 169 hands verified${placeholderTag}`,
    );
  }
}

if (hasFailures) {
  process.exit(1);
}
