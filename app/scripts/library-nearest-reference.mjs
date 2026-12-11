// Writes, for every one of the 1,755 flop classes, the nearest library flop and its distance as
// the library tool computes them (cfr-library tools/library-flops.js), for two flop lists: the
// pilot's five library flops and the 100-flop list. The app's tests compare its own matching
// against this file.
//
//   node scripts/library-nearest-reference.mjs --tool <cfr-library>/tools/library-flops.js \
//     --pilot <library-out>/manifest.json --list <cfr-library>/library/flops/greedy-100.json \
//     --out tests/fixtures/library/nearest.json
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, '')] = argv[i + 1];
if (!args.tool || !args.pilot || !args.list || !args.out) {
  console.error('usage: node scripts/library-nearest-reference.mjs --tool <library-flops.js> --pilot <manifest.json> --list <greedy-100.json> --out <file>');
  process.exit(2);
}

const LF = createRequire(import.meta.url)(path.resolve(args.tool));
const classes = LF.allClasses().map((c) => c.key);

function table(names) {
  const keys = names.map((n) => LF.canonicalOf(n));
  const byKey = new Map(keys.map((k, i) => [k, names[i]]));
  return Object.fromEntries(
    classes.map((k) => {
      const hit = LF.nearest(k, keys);
      return [k, hit ? [byKey.get(hit.key), hit.distance] : null];
    }),
  );
}

const pilotFlops = JSON.parse(readFileSync(args.pilot, 'utf8')).flops;
const list = JSON.parse(readFileSync(args.list, 'utf8')).flops;
const out = {
  schema: 'library-nearest-reference-v1',
  tool: { file: path.basename(args.tool), sha256: createHash('sha256').update(readFileSync(path.resolve(args.tool))).digest('hex') },
  classes: classes.length,
  lists: {
    pilot: { flops: pilotFlops, nearest: table(pilotFlops) },
    greedy100: { flops: list, nearest: table(list) },
  },
};
writeFileSync(args.out, JSON.stringify(out) + '\n');
console.log(`${args.out}: ${classes.length} classes, pilot ${pilotFlops.length} flops, list ${list.length} flops`);
