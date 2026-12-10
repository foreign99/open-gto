// Dumps reference values for one solved library flop, read with the library tool's own decoder
// (cfr-library tools/ogto.js), so the app's TypeScript reader can be checked against the writer's
// side. Also copies that flop's packed files, a one-entry manifest and the tool's solver sample.
//
//   node scripts/library-reference.mjs --tool <cfr-library>/tools/ogto.js --dir <library-out> \
//     --entry btn-vs-bb__Qc9c6c --out tests/fixtures/library
//
// Without --out it prints the summary only.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) out[argv[i].replace(/^--/, '')] = argv[i + 1];
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (!args.tool || !args.dir || !args.entry) {
  console.error('usage: node scripts/library-reference.mjs --tool <ogto.js> --dir <library-out> --entry <id> [--out <dir>]');
  process.exit(2);
}

const OG = createRequire(import.meta.url)(path.resolve(args.tool));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const RANKS = '23456789TJQKA';
const SUITS = 'cdhs';
const cardName = (c) => RANKS[c >> 2] + SUITS[c & 3];

function handClass(a, b) {
  const [hi, lo] = (a >> 2) >= (b >> 2) ? [a, b] : [b, a];
  if (hi >> 2 === lo >> 2) return RANKS[hi >> 2] + RANKS[lo >> 2];
  return RANKS[hi >> 2] + RANKS[lo >> 2] + ((hi & 3) === (lo & 3) ? 's' : 'o');
}

/** Weighted mean action percentages per hand class at one decision node, as the grid shows them. */
function cellFreqs(chunk, node) {
  const combos = node.player === 0 ? chunk.oopCombos : chunk.ipCombos;
  const na = node.actions.length;
  const cells = {};
  combos.forEach(([a, b], h) => {
    const w = node.weights[h] / 255;
    if (w === 0) return;
    const key = handClass(a, b);
    const cell = (cells[key] ??= { weight: 0, sums: new Array(na).fill(0) });
    cell.weight += w;
    for (let k = 0; k < na; k++) cell.sums[k] += w * node.strategies[h * na + k] * (100 / chunk.steps);
  });
  return Object.fromEntries(
    Object.entries(cells).map(([k, c]) => [k, c.sums.map((s) => Math.round((s / c.weight) * 1e4) / 1e4)]),
  );
}

function summary(chunk) {
  return {
    version: chunk.version,
    street: chunk.street,
    board: chunk.board,
    boardNames: chunk.board.map(cardName),
    startingPot: chunk.startingPot,
    effectiveStack: chunk.effectiveStack,
    oopCombos: chunk.oopCombos.length,
    ipCombos: chunk.ipCombos.length,
    turnIsoSha256: chunk.turnIsoCard ? sha(chunk.turnIsoCard) : null,
    turnSuitPermSha256: chunk.turnSuitPerm ? sha(chunk.turnSuitPerm) : null,
    nodes: chunk.nodes.map((n) => {
      const base = { type: n.type, pot: n.pot, stack: n.stack, reach: n.reach };
      if (n.type === 'decision') {
        return {
          ...base,
          player: n.player,
          actions: n.actions,
          strategiesSha256: sha(n.strategies),
          weightsSha256: sha(n.weights),
        };
      }
      if (n.type === 'chance') return { ...base, lineId: n.lineId, hasTurns: n.hasTurns };
      return base;
    }),
  };
}

const dir = path.resolve(args.dir);
const manifest = JSON.parse(readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
const entry = manifest.entries.find((e) => e.id === args.entry);
if (!entry) throw new Error(`no entry ${args.entry} in the manifest`);

const spot = readFileSync(path.join(dir, entry.files.spot));
const turns = readFileSync(path.join(dir, entry.files.turns));
const header = OG.readSpotHeader(spot);
const flop = OG.decodeChunk(OG.readFlopChunk(spot, header));
OG.checkChunk(flop);

const decisions = flop.nodes.map((n, i) => ({ n, i })).filter(({ n }) => n.type === 'decision');
const cells = Object.fromEntries(decisions.slice(0, 3).map(({ n, i }) => [i, cellFreqs(flop, n)]));

// Three turn chunks: the first, middle and last entry of the most reached line with turns.
const lines = flop.nodes.filter((n) => n.type === 'chance' && n.hasTurns).sort((a, b) => b.reach - a.reach);
const table = header.turns.find((l) => l.line === lines[0].lineId);
const picks = [0, Math.floor(table.cards.length / 2), table.cards.length - 1].map((k) => table.cards[k]);
const turnRefs = picks.map(([card]) => {
  const raw = OG.readTurnChunk(header, turns, table.line, card, false);
  const chunk = OG.decodeChunk(raw);
  OG.checkChunk(chunk);
  return { line: table.line, card, rawSha256: sha(raw), summary: summary(chunk), cells: { 0: cellFreqs(chunk, chunk.nodes[0]) } };
});

const reference = {
  schema: 'library-reference-v1',
  tool: { file: path.basename(args.tool), sha256: sha(readFileSync(path.resolve(args.tool))) },
  entry: entry.id,
  header: {
    library: header.library,
    flop: header.flop,
    matchup: header.matchup,
    chipsPerBb: header.chipsPerBb,
    ogtoVersion: header.ogtoVersion,
    strategySteps: header.strategySteps,
    turnsBytes: header.turnsBytes,
    turnsSha256: header.turnsSha256,
    turnLines: header.turns.map((l) => ({ line: l.line, cards: l.cards.length })),
  },
  flop: summary(flop),
  cells,
  turns: turnRefs,
};

console.log(
  `${entry.id}: ${flop.nodes.length} flop nodes, ${decisions.length} decisions, ${header.turns.length} turn lines; ` +
    `turn refs ${turnRefs.map((t) => `${t.line}/${cardName(t.card)}`).join(', ')}`,
);

if (args.out) {
  const out = path.resolve(args.out);
  for (const f of [entry.files.spot, entry.files.turns]) {
    mkdirSync(path.dirname(path.join(out, f)), { recursive: true });
    copyFileSync(path.join(dir, f), path.join(out, f));
  }
  copyFileSync(path.join(dir, 'samples', `${entry.id}.json`), path.join(out, 'sample.json'));
  const one = { ...manifest, flops: [entry.flop], holdoutFlops: [], entries: [entry] };
  writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(one, null, 1) + '\n');
  writeFileSync(path.join(out, 'reference.json'), JSON.stringify(reference) + '\n');
  console.log(`wrote ${out}`);
}
