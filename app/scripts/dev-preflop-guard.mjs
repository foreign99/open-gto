import fs from 'node:fs';
import path from 'node:path';

/**
 * The placeholder files the dev generator may write. The six-player and nine-player cash files
 * hold solved charts and are not here on purpose: they come from the solver export, never from
 * the generator.
 */
export const DEV_PLACEHOLDER_TARGETS = [
  ['mtt', '6max', 40],
  ['mtt', '9max', 40],
  ['mtt', '6max', 20],
  ['mtt', '9max', 20],
];

/** Files that must never be overwritten by generated placeholder data. */
export const SOLVED_FILE_NAMES = ['cash-6max-100bb.json', 'cash-9max-100bb.json'];

/** Throws when writing `fileName` into `outDir` would replace solved charts. */
export function assertNotSolved(outDir, fileName) {
  if (SOLVED_FILE_NAMES.includes(fileName)) {
    throw new Error(`Refusing to write ${fileName}: it holds solved charts. Use npm run convert:solver.`);
  }
  const full = path.join(outDir, fileName);
  if (!fs.existsSync(full)) return;
  const status = JSON.parse(fs.readFileSync(full, 'utf8'))?.source?.status;
  if (status === 'solved') {
    throw new Error(`Refusing to overwrite ${fileName}: its source status is "solved".`);
  }
}
