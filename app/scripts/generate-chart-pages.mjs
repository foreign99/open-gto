import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_ORIGIN } from './sitemap.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, '../src/data');

const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'];
const TOTAL_COMBOS = 1326;
const VS_RAISE_MIN_WEIGHT = 0.05;

const SEAT_NAMES = {
  UTG: 'Under the gun (UTG)',
  'UTG+1': 'UTG+1',
  'UTG+2': 'UTG+2',
  LJ: 'Lojack (LJ)',
  HJ: 'Hijack (HJ)',
  CO: 'Cutoff (CO)',
  BTN: 'Button (BTN)',
  SB: 'Small blind (SB)',
  BB: 'Big blind (BB)',
};

const SIX_MAX_SEATS = ['UTG', 'HJ', 'CO', 'BTN', 'SB'];
const NINE_MAX_SEATS = ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB'];

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function seatSlug(seat) {
  return seat.toLowerCase().replaceAll('+', '-plus-');
}

function sizeSlug(openSizeBb) {
  return `${String(openSizeBb).replaceAll('.', '-')}bb`;
}

export function openingChartPath(chart) {
  if (chart.format === '9max') {
    return `/charts/9max/${seatSlug(chart.heroSeat)}-open/`;
  }
  return `/charts/6max/${seatSlug(chart.heroSeat)}-open-${sizeSlug(chart.openSizeBb)}/`;
}

export function vsRaiseChartPath(chart) {
  return `/charts/6max/${seatSlug(chart.heroSeat)}-vs-${seatSlug(chart.villainSeat)}-${chart.situation}/`;
}

function handAt(row, col) {
  if (row === col) return `${RANKS[row]}${RANKS[col]}`;
  if (row < col) return `${RANKS[row]}${RANKS[col]}s`;
  return `${RANKS[col]}${RANKS[row]}o`;
}

function comboCount(hand) {
  if (hand.length === 2) return 6;
  return hand.endsWith('s') ? 4 : 12;
}

function formatOneDecimal(pct) {
  return `${pct.toFixed(1)}%`;
}

function formatWholePct(pct) {
  if (pct > 0 && pct < 0.5) return 'under 1%';
  return `${Math.round(pct)}%`;
}

export function computeOpeningTotals(chart) {
  let allinCombos = 0;
  let raiseCombos = 0;
  let foldCombos = 0;
  let pureRaiseHands = 0;
  let mixedHands = 0;
  let closeHands = 0;

  for (const [hand, freq] of Object.entries(chart.hands)) {
    const combos = comboCount(hand);
    const allin = freq.allin ?? 0;
    const raiseTotal = Math.min(100, freq.raise + allin);
    const fold = Math.max(0, 100 - raiseTotal);
    allinCombos += (combos * allin) / 100;
    raiseCombos += (combos * raiseTotal) / 100;
    foldCombos += (combos * fold) / 100;
    if (raiseTotal >= 95) pureRaiseHands += 1;
    else if (raiseTotal > 5) mixedHands += 1;
    if (freq.close) closeHands += 1;
  }

  return {
    playedPct: (raiseCombos / TOTAL_COMBOS) * 100,
    raisePct: (raiseCombos / TOTAL_COMBOS) * 100,
    allinPct: (allinCombos / TOTAL_COMBOS) * 100,
    callPct: 0,
    foldPct: (foldCombos / TOTAL_COMBOS) * 100,
    playedCombos: Math.round(raiseCombos),
    foldCombos: Math.round(foldCombos),
    pureRaiseHands,
    mixedHands,
    closeHands,
  };
}

export function computeVsRaiseTotals(chart) {
  const { fold, call, raise, allin } = chart.totals;
  const playedPct = Math.max(0, Math.min(100, call + raise + allin));
  let inRangeHands = 0;
  let closeHands = 0;
  for (const cell of Object.values(chart.hands)) {
    if (cell.inRange && cell.heroWeight >= VS_RAISE_MIN_WEIGHT) {
      inRangeHands += 1;
      if (cell.close) closeHands += 1;
    }
  }
  return {
    playedPct,
    allinPct: allin,
    raisePct: raise,
    callPct: call,
    foldPct: fold,
    heroCombos: Math.round(chart.heroRange.combos),
    heroPctOf1326: chart.heroRange.pctOf1326,
    inRangeHands,
    closeHands,
  };
}

function buildChartsCss() {
  const barRules = [];
  for (let p = 0; p <= 100; p += 1) {
    barRules.push(`.w-${p} { width: ${p}%; }`);
  }
  return `:root {
  color-scheme: dark;
  --bg-canvas: #0e0e0d;
  --bg-surface: #161513;
  --bg-raised: #1d1c19;
  --border-hairline: #24221e;
  --border-strong: #3b3832;
  --control-edge: #746c5d;
  --ink-primary: #f3efe6;
  --ink-muted: #b4ad9f;
  --ink-faint: #9c9587;
  --brand-primary: #d6bc8b;
  --brand-hover: #e3cda3;
  --brand-ink: #1a1711;
  --focus-ring: #f0dfbd;
  --warn-bg: #1f1a10;
  --warn-border: #5c4718;
  --warn-ink: #f2c66d;
  --matrix-tray: #121110;
  --act-allin: #4f1b28;
  --act-allin-stripe: #a9606e;
  --act-allin-ink: #f7f4ec;
  --act-raise: #ae524b;
  --act-raise-ink: #f7f4ec;
  --act-call: #5a9c7c;
  --act-call-ink: #030705;
  --act-fold: #4c6283;
  --act-fold-ink: #e0e6f0;
  --act-divider: #0e0e0d;
  --act-cell-ink: #f4f1ea;
  --act-oor-bg: #1b1a17;
  --act-oor-stripe: #211f1b;
  --act-oor-edge: #6c6558;
  --act-oor-ink: #a59e90;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  background: var(--bg-canvas);
  color: var(--ink-primary);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}

a { color: var(--brand-primary); }
a:hover { color: var(--brand-hover); }
a:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px; }

.site-header {
  border-bottom: 1px solid var(--border-hairline);
  background: var(--bg-surface);
}

.site-header-inner,
.page {
  width: 100%;
  max-width: 68rem;
  margin: 0 auto;
  padding-inline: 1.25rem;
}

.site-header-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1.5rem;
  min-height: 3.75rem;
  padding-block: 0.65rem;
}

.brand {
  font-weight: 700;
  letter-spacing: 0.04em;
  text-decoration: none;
  color: var(--ink-primary);
}

.top-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
  font-size: 0.92rem;
}

.top-nav a { color: var(--ink-muted); text-decoration: none; }
.top-nav a:hover { color: var(--ink-primary); }

.page { padding-block: 1.75rem 3.5rem; }

.crumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0 0 1rem;
  padding: 0;
  list-style: none;
  font-size: 0.875rem;
  color: var(--ink-faint);
}

.crumbs li + li::before {
  content: "/";
  margin-right: 0.4rem;
  color: var(--border-strong);
}

.crumbs a { color: var(--ink-muted); text-decoration: none; }
.crumbs a:hover { color: var(--ink-primary); text-decoration: underline; }

h1 {
  margin: 0;
  font-size: clamp(1.75rem, 3.6vw, 2.5rem);
  line-height: 1.15;
  letter-spacing: -0.025em;
}

h2 { margin: 2rem 0 0.75rem; font-size: 1.25rem; line-height: 1.25; }
h3 { margin: 1.25rem 0 0.5rem; font-size: 1.02rem; color: var(--ink-primary); }

.lede {
  margin: 0.75rem 0 0;
  max-width: 46rem;
  color: var(--ink-muted);
  font-size: 1.02rem;
}

.badge-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.85rem;
}

.chip {
  display: inline-flex;
  align-items: center;
  padding: 0.2rem 0.65rem;
  border-radius: 999px;
  font-size: 0.82rem;
  font-weight: 600;
  background: var(--bg-raised);
  border: 1px solid var(--border-strong);
  color: var(--ink-muted);
}

.chip-review {
  background: var(--warn-bg);
  border-color: var(--warn-border);
  color: var(--warn-ink);
}

.cta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 1.25rem;
}

.btn-primary,
.btn-quiet {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 2.75rem;
  padding: 0 1.25rem;
  border-radius: 0.75rem;
  font-size: 0.95rem;
  font-weight: 600;
  text-decoration: none;
}

.btn-primary { background: var(--brand-primary); color: var(--brand-ink); }
.btn-primary:hover { background: var(--brand-hover); color: var(--brand-ink); }
.btn-quiet { background: var(--bg-raised); color: var(--ink-primary); border: 1px solid var(--border-strong); }
.btn-quiet:hover { border-color: var(--control-edge); color: var(--ink-primary); }

.chart-layout {
  display: grid;
  gap: 1.75rem;
  margin-top: 1.75rem;
}

@media (min-width: 56rem) {
  .chart-layout {
    grid-template-columns: minmax(0, 1.35fr) minmax(17rem, 0.85fr);
    align-items: start;
  }
}

.matrix-card,
.panel {
  background: var(--bg-surface);
  border: 1px solid var(--border-hairline);
  border-radius: 1rem;
  padding: 1.15rem;
}

.matrix-card h2,
.panel h2 { margin-top: 0; }

.matrix-tray {
  background: var(--matrix-tray);
  border: 1px solid var(--border-hairline);
  border-radius: 0.75rem;
  padding: 0.5rem;
}

.hand-grid {
  width: 100%;
  border-collapse: separate;
  border-spacing: 2px;
  table-layout: fixed;
}

.hand-grid td {
  position: relative;
  overflow: hidden;
  text-align: center;
  vertical-align: middle;
  padding: 0;
  height: 2.35rem;
  border-radius: 0.25rem;
  border: 1px solid rgb(255 255 255 / 0.08);
  font-size: clamp(0.62rem, 1.45vw, 0.78rem);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.cell-allin {
  background-color: var(--act-allin);
  background-image: repeating-linear-gradient(135deg, var(--act-allin-stripe) 0 2px, transparent 2px 5px);
  color: var(--act-allin-ink);
}

.cell-raise { background: var(--act-raise); color: var(--act-raise-ink); }
.cell-call { background: var(--act-call); color: var(--act-call-ink); }
.cell-fold { background: var(--act-fold); color: var(--act-fold-ink); }

.cell-oor {
  background-color: var(--act-oor-bg);
  background-image: repeating-linear-gradient(135deg, var(--act-oor-stripe) 0 4px, transparent 4px 8px);
  border-style: dashed;
  border-color: var(--act-oor-edge);
  color: var(--act-oor-ink);
}

.cell-mixed {
  background: var(--act-fold);
  color: var(--act-cell-ink);
}

.cell-fills {
  position: absolute;
  inset: 0;
  display: flex;
  pointer-events: none;
}

.cell-fills > span { height: 100%; display: block; }
.fill-allin {
  background-color: var(--act-allin);
  background-image: repeating-linear-gradient(135deg, var(--act-allin-stripe) 0 2px, transparent 2px 5px);
}
.fill-raise { background: var(--act-raise); }
.fill-call { background: var(--act-call); }
.fill-fold { background: var(--act-fold); }

.cell-label {
  position: relative;
  z-index: 1;
  text-shadow: 0 1px 2px rgb(14 14 13 / 0.7);
}

.close-dot {
  position: absolute;
  top: 2px;
  right: 2px;
  z-index: 2;
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: var(--act-cell-ink);
  border: 1px solid var(--act-divider);
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem 1.25rem;
  margin: 0.9rem 0 0;
  padding: 0;
  list-style: none;
  font-size: 0.86rem;
  color: var(--ink-muted);
}

.legend li { display: inline-flex; align-items: center; gap: 0.45rem; }

.swatch {
  display: inline-block;
  width: 0.85rem;
  height: 0.85rem;
  border-radius: 0.2rem;
  border: 1px solid rgb(255 255 255 / 0.14);
}

.swatch-allin {
  background-color: var(--act-allin);
  background-image: repeating-linear-gradient(135deg, var(--act-allin-stripe) 0 2px, transparent 2px 5px);
}
.swatch-raise { background: var(--act-raise); }
.swatch-call { background: var(--act-call); }
.swatch-mixed { background: linear-gradient(90deg, var(--act-raise) 0 50%, var(--act-fold) 50% 100%); }
.swatch-fold { background: var(--act-fold); }
.swatch-oor {
  background-color: var(--act-oor-bg);
  background-image: repeating-linear-gradient(135deg, var(--act-oor-stripe) 0 3px, transparent 3px 6px);
  border-style: dashed;
  border-color: var(--act-oor-edge);
}
.swatch-close {
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 999px;
  background: var(--act-cell-ink);
  border-color: var(--act-divider);
}

.stat-headline {
  margin: 0;
  font-size: 2rem;
  font-weight: 700;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.stat-sub { margin: 0.35rem 0 0; color: var(--ink-muted); font-size: 0.95rem; }

.share-bar {
  display: flex;
  height: 0.65rem;
  margin: 1rem 0;
  border-radius: 999px;
  overflow: hidden;
  background: var(--act-fold);
}

.share-bar > span { height: 100%; display: block; }

${barRules.join('\n')}

.stat-list {
  display: grid;
  gap: 0.5rem;
  margin: 0.75rem 0 0;
  padding: 0;
  list-style: none;
  font-size: 0.92rem;
  color: var(--ink-muted);
}

.stat-list strong { color: var(--ink-primary); }

.note-box {
  margin-top: 1.25rem;
  padding: 0.95rem 1rem;
  border-radius: 0.75rem;
  background: var(--warn-bg);
  border: 1px solid var(--warn-border);
  color: var(--ink-primary);
  font-size: 0.92rem;
}

.note-box p { margin: 0; }
.note-box p + p { margin-top: 0.5rem; }

.link-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
  gap: 0.65rem;
  margin: 0.75rem 0 0;
  padding: 0;
  list-style: none;
}

.link-card {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: 0.75rem 0.9rem;
  border-radius: 0.75rem;
  background: var(--bg-surface);
  border: 1px solid var(--border-hairline);
  text-decoration: none;
  color: var(--ink-primary);
}

.link-card:hover { border-color: var(--control-edge); color: var(--ink-primary); }
.link-card-meta { font-size: 0.84rem; color: var(--ink-muted); }

.site-footer {
  margin-top: 3rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--border-hairline);
  font-size: 0.875rem;
  color: var(--ink-faint);
}

.prose { max-width: 46rem; margin-top: 1.75rem; }
.prose p { margin: 0.85rem 0; color: var(--ink-muted); }
.prose strong { color: var(--ink-primary); }
.prose code {
  padding: 0.1rem 0.35rem;
  border-radius: 0.3rem;
  background: var(--bg-raised);
  color: var(--ink-primary);
  font-size: 0.88em;
}
.prose-list { margin: 0.85rem 0; padding-left: 1.35rem; color: var(--ink-muted); }
.prose-list li + li { margin-top: 0.4rem; }
.prose-section { margin-top: 1.5rem; }
.doc-pre {
  margin: 1rem 0;
  padding: 1rem;
  overflow-x: auto;
  border-radius: 0.75rem;
  background: var(--bg-surface);
  border: 1px solid var(--border-hairline);
  color: var(--ink-primary);
  font-size: 0.85rem;
  line-height: 1.45;
}
.table-wrap { margin: 1.15rem 0; overflow-x: auto; }
.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
  background: var(--bg-surface);
  border: 1px solid var(--border-hairline);
}
.data-table th,
.data-table td {
  padding: 0.55rem 0.75rem;
  text-align: left;
  border-bottom: 1px solid var(--border-hairline);
}
.data-table th { color: var(--ink-primary); background: var(--bg-raised); font-weight: 600; }
.data-table td { color: var(--ink-muted); }

.faq-list,
.glossary-list {
  display: grid;
  gap: 0.85rem;
  margin: 1.25rem 0 0;
  max-width: 48rem;
}
.faq-item,
.glossary-item {
  padding: 0.95rem 1.05rem;
  border-radius: 0.75rem;
  background: var(--bg-surface);
  border: 1px solid var(--border-hairline);
}
.faq-item dt,
.glossary-item dt { font-weight: 600; color: var(--ink-primary); }
.faq-item dd,
.glossary-item dd { margin: 0.35rem 0 0; color: var(--ink-muted); }

@media (max-width: 40rem) {
  .hand-grid td { height: 1.8rem; font-size: 0.56rem; }
  .matrix-card, .panel { padding: 0.85rem; }
}
`;
}

function pageShell({ title, description, canonicalPath, crumbs, bodyHtml, dataAttrs = '' }) {
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;
  const crumbsHtml = crumbs
    .map((c, idx) =>
      idx === crumbs.length - 1
        ? `<li aria-current="page">${escapeHtml(c.label)}</li>`
        : `<li><a href="${escapeHtml(c.href)}">${escapeHtml(c.label)}</a></li>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <meta name="color-scheme" content="dark" />
    <meta name="theme-color" content="#111110" />
    <link rel="icon" href="/favicon.ico" sizes="48x48" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="GTO Libre" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:image" content="${SITE_ORIGIN}/og-image.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="GTO Libre. Free poker charts and practice." />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${SITE_ORIGIN}/og-image.png" />
    <meta name="twitter:image:alt" content="GTO Libre. Free poker charts and practice." />
    <link rel="stylesheet" href="/charts/charts.css" />
  </head>
  <body>
    <header class="site-header">
      <div class="site-header-inner">
        <a class="brand" href="/">GTO LIBRE</a>
        <nav class="top-nav" aria-label="Site navigation">
          <a href="/charts/">All charts</a>
          <a href="/learn-poker/">Learn poker</a>
          <a href="/#/learn">Interactive charts</a>
          <a href="/#/practice">Practice drill</a>
          <a href="/#/about">About</a>
        </nav>
      </div>
    </header>
    <main class="page"${dataAttrs}>
      <ol class="crumbs" aria-label="Breadcrumb">${crumbsHtml}</ol>
${bodyHtml}
      <footer class="site-footer">
        <p>GTO Libre is a free poker study tool for use away from the table. No account needed. <a href="/learn-poker/how-the-charts-were-made/">How the charts were made</a>.</p>
      </footer>
    </main>
  </body>
</html>
`;
}

function renderMixedSegments(segments) {
  const positive = segments.filter((s) => s.pct > 0);
  const rounded = positive.map((s) => ({ ...s, w: Math.round(s.pct) }));
  const totalW = rounded.reduce((sum, s) => sum + s.w, 0);
  if (totalW !== 100 && rounded.length > 0) {
    rounded[rounded.length - 1].w = Math.max(0, rounded[rounded.length - 1].w + (100 - totalW));
  }
  return rounded
    .filter((s) => s.w > 0)
    .map((s) => `<span class="fill-${s.kind} w-${Math.min(100, s.w)}"></span>`)
    .join('');
}

function renderOpeningGrid(chart) {
  const rows = [];
  for (let r = 0; r < 13; r += 1) {
    const cells = [];
    for (let c = 0; c < 13; c += 1) {
      const hand = handAt(r, c);
      const freq = chart.hands[hand];
      const raisePct = Math.min(100, freq.raise + (freq.allin ?? 0));
      const foldPct = Math.max(0, 100 - raisePct);
      const closeDot = freq.close ? '<span class="close-dot" aria-hidden="true"></span>' : '';
      const titleText = `${hand}: raise ${Math.round(raisePct)}%, fold ${Math.round(foldPct)}%${freq.close ? ' (close decision)' : ''}`;
      if (raisePct >= 95) {
        cells.push(`<td class="cell-raise" title="${escapeHtml(titleText)}">${escapeHtml(hand)}${closeDot}</td>`);
      } else if (raisePct <= 5) {
        cells.push(`<td class="cell-fold" title="${escapeHtml(titleText)}">${escapeHtml(hand)}${closeDot}</td>`);
      } else {
        const fills = renderMixedSegments([
          { kind: 'raise', pct: raisePct },
          { kind: 'fold', pct: foldPct },
        ]);
        cells.push(
          `<td class="cell-mixed" title="${escapeHtml(titleText)}"><span class="cell-fills" aria-hidden="true">${fills}</span><span class="cell-label">${escapeHtml(hand)}</span>${closeDot}</td>`,
        );
      }
    }
    rows.push(`<tr>${cells.join('')}</tr>`);
  }
  return rows.join('\n                ');
}

function renderVsRaiseGrid(chart) {
  const rows = [];
  for (let r = 0; r < 13; r += 1) {
    const cells = [];
    for (let c = 0; c < 13; c += 1) {
      const hand = handAt(r, c);
      const cell = chart.hands[hand];
      if (!cell?.inRange || cell.heroWeight < VS_RAISE_MIN_WEIGHT) {
        cells.push(`<td class="cell-oor" title="${escapeHtml(`${hand}: not in range`)}">${escapeHtml(hand)}</td>`);
        continue;
      }
      const allin = cell.allin ?? 0;
      const raise = cell.raise ?? 0;
      const call = cell.call ?? 0;
      const fold = cell.fold ?? 0;
      const closeDot = cell.close ? '<span class="close-dot" aria-hidden="true"></span>' : '';
      const parts = [];
      if (allin > 0) parts.push(`all-in ${Math.round(allin)}%`);
      if (raise > 0) parts.push(`raise ${Math.round(raise)}%`);
      if (call > 0) parts.push(`call ${Math.round(call)}%`);
      if (fold > 0) parts.push(`fold ${Math.round(fold)}%`);
      const titleText = `${hand}: ${parts.join(', ')}${cell.close ? ' (close decision)' : ''}`;

      if (allin >= 95) {
        cells.push(`<td class="cell-allin" title="${escapeHtml(titleText)}">${escapeHtml(hand)}${closeDot}</td>`);
      } else if (raise >= 95) {
        cells.push(`<td class="cell-raise" title="${escapeHtml(titleText)}">${escapeHtml(hand)}${closeDot}</td>`);
      } else if (call >= 95) {
        cells.push(`<td class="cell-call" title="${escapeHtml(titleText)}">${escapeHtml(hand)}${closeDot}</td>`);
      } else if (fold >= 95) {
        cells.push(`<td class="cell-fold" title="${escapeHtml(titleText)}">${escapeHtml(hand)}${closeDot}</td>`);
      } else {
        const fills = renderMixedSegments([
          { kind: 'allin', pct: allin },
          { kind: 'raise', pct: raise },
          { kind: 'call', pct: call },
          { kind: 'fold', pct: fold },
        ]);
        cells.push(
          `<td class="cell-mixed" title="${escapeHtml(titleText)}"><span class="cell-fills" aria-hidden="true">${fills}</span><span class="cell-label">${escapeHtml(hand)}</span>${closeDot}</td>`,
        );
      }
    }
    rows.push(`<tr>${cells.join('')}</tr>`);
  }
  return rows.join('\n                ');
}

function buildOpeningPage(chart, sixMax, nineMax, readyVsRaise) {
  const stats = computeOpeningTotals(chart);
  const isSixMax = chart.format === '6max';
  const tableLabel = isSixMax ? 'Six-player' : 'Nine-player';
  const shortTable = isSixMax ? '6-max' : '9-max';
  const isInReview = isSixMax && chart.openSizeBb === 2.5;
  const raiseWhole = Math.round(stats.raisePct);
  const foldWhole = 100 - raiseWhole;
  const canonicalPath = openingChartPath(chart);

  const title = isSixMax
    ? `${shortTable} ${chart.heroSeat} opening range (100bb, ${chart.openSizeBb}bb) | GTO Libre`
    : `${shortTable} ${chart.heroSeat} opening range (100bb) | GTO Libre`;

  const description = isSixMax
    ? `Six-player 100bb cash ${chart.heroSeat} opening chart for a ${chart.openSizeBb}bb raise. Raises ${formatOneDecimal(stats.raisePct)} of starting hands.${isInReview ? ' In review.' : ''} Free to use.`
    : `Nine-player 100bb cash ${chart.heroSeat} opening chart (${chart.openSizeBb}bb raise). Raises ${formatOneDecimal(stats.raisePct)} of starting hands. Free to use.`;

  const h1 = isSixMax
    ? `${tableLabel} ${chart.heroSeat} opening range (100bb, ${chart.openSizeBb}bb raise)`
    : `${tableLabel} ${chart.heroSeat} opening range (100bb)`;

  const dataset = isSixMax ? sixMax : nineMax;
  const seats = isSixMax ? SIX_MAX_SEATS : NINE_MAX_SEATS;
  const neighborLinks = seats
    .filter((seat) => seat !== chart.heroSeat)
    .map((seat) => {
      const other = dataset.charts.find((c) => c.heroSeat === seat && c.openSizeBb === chart.openSizeBb);
      if (!other) return '';
      const s = computeOpeningTotals(other);
      return `<li><a class="link-card" href="${openingChartPath(other)}"><span>${escapeHtml(SEAT_NAMES[seat] ?? seat)} open${isSixMax ? ` (${chart.openSizeBb}bb)` : ''}</span><span class="link-card-meta">Raises ${formatOneDecimal(s.raisePct)} of hands</span></a></li>`;
    })
    .filter(Boolean);

  const otherSizeLinks = isSixMax
    ? [2, 2.5, 3]
        .filter((size) => size !== chart.openSizeBb)
        .map((size) => {
          const other = sixMax.charts.find((c) => c.heroSeat === chart.heroSeat && c.openSizeBb === size);
          if (!other) return '';
          const s = computeOpeningTotals(other);
          return `<li><a class="link-card" href="${openingChartPath(other)}"><span>${escapeHtml(chart.heroSeat)} open (${size}bb raise)${size === 2.5 ? ' (in review)' : ''}</span><span class="link-card-meta">Raises ${formatOneDecimal(s.raisePct)} of hands</span></a></li>`;
        })
        .filter(Boolean)
    : [];

  const facingOpenLinks = isSixMax
    ? readyVsRaise
        .filter((c) => c.situation === 'facing-open' && c.villainSeat === chart.heroSeat)
        .map((c) => {
          const s = computeVsRaiseTotals(c);
          return `<li><a class="link-card" href="${vsRaiseChartPath(c)}"><span>${escapeHtml(c.heroSeat)} facing ${escapeHtml(chart.heroSeat)} open</span><span class="link-card-meta">Plays ${formatOneDecimal(s.playedPct)} (in review)</span></a></li>`;
        })
    : [];

  const facing3betLinks = isSixMax
    ? readyVsRaise
        .filter((c) => c.situation === 'facing-3bet' && c.heroSeat === chart.heroSeat)
        .map((c) => {
          const s = computeVsRaiseTotals(c);
          return `<li><a class="link-card" href="${vsRaiseChartPath(c)}"><span>${escapeHtml(chart.heroSeat)} facing ${escapeHtml(c.villainSeat)} three-bet</span><span class="link-card-meta">Continues ${formatOneDecimal(s.playedPct)} (in review)</span></a></li>`;
        })
    : [];

  const matchingSection =
    facingOpenLinks.length > 0 || facing3betLinks.length > 0
      ? `      <section aria-labelledby="facing-heading">
        <h2 id="facing-heading">Matching facing-a-raise charts (in review)</h2>
        ${facingOpenLinks.length > 0 ? `<h3>Facing a ${escapeHtml(chart.heroSeat)} open</h3>\n        <ul class="link-grid">\n          ${facingOpenLinks.join('\n          ')}\n        </ul>` : ''}
        ${facing3betLinks.length > 0 ? `<h3>${escapeHtml(chart.heroSeat)} facing a three-bet</h3>\n        <ul class="link-grid">\n          ${facing3betLinks.join('\n          ')}\n        </ul>` : ''}
      </section>`
      : '';

  const reviewBadge = isInReview ? '\n        <span class="chip chip-review">2.5bb solve in review</span>' : '';
  const reviewParagraph = isInReview
    ? `<p><strong>In review:</strong> the six-player 2.5bb solve comes from a newer calibration pass on 39 sample flops and is still in review. Some boundary hands may move in a later update.</p>`
    : '';

  const bodyHtml = `      <h1>${escapeHtml(h1)}</h1>
      <p class="lede">
        First to act from ${escapeHtml(SEAT_NAMES[chart.heroSeat] ?? chart.heroSeat)} at a ${tableLabel.toLowerCase()} 100 big blind cash table with no ante and a ${chart.openSizeBb} big blind raise size.
        ${escapeHtml(chart.summaryNote)}
      </p>

      <div class="badge-row">
        <span class="chip">${isSixMax ? '6-player cash' : '9-player cash'}</span>
        <span class="chip">100bb stacks</span>
        <span class="chip">Open to ${chart.openSizeBb}bb</span>${reviewBadge}
      </div>

      <div class="cta-row">
        <a class="btn-primary" href="/#/learn">Open interactive chart in GTO Libre</a>
        <a class="btn-quiet" href="/#/practice/spot/${escapeHtml(chart.id)}">Drill this spot</a>
      </div>

      <div class="chart-layout">
        <section class="matrix-card" aria-labelledby="grid-heading">
          <h2 id="grid-heading">13 by 13 starting hand chart</h2>
          <div class="matrix-tray">
            <table class="hand-grid" aria-label="${escapeHtml(h1)}">
              <tbody>
                ${renderOpeningGrid(chart)}
              </tbody>
            </table>
          </div>
          <ul class="legend" aria-label="Chart legend">
            <li><span class="swatch swatch-raise" aria-hidden="true"></span>Raise (95% or more)</li>
            <li><span class="swatch swatch-mixed" aria-hidden="true"></span>Mixed raise and fold (6% to 94%)</li>
            <li><span class="swatch swatch-fold" aria-hidden="true"></span>Fold (5% or less)</li>
            <li><span class="swatch swatch-close" aria-hidden="true"></span>Close decision (within 0.05bb)</li>
          </ul>
        </section>

        <aside class="panel" aria-labelledby="totals-heading">
          <h2 id="totals-heading">Action totals</h2>
          <p class="stat-headline">${formatOneDecimal(stats.raisePct)} raise</p>
          <p class="stat-sub">${escapeHtml(chart.heroSeat)} raises ${formatWholePct(stats.raisePct)} of all 1,326 starting hands and folds ${formatWholePct(stats.foldPct)}.</p>

          <div class="share-bar" role="img" aria-label="Raise ${raiseWhole} percent, fold ${foldWhole} percent">
            <span class="fill-raise w-${raiseWhole}"></span>
          </div>

          <ul class="stat-list">
            <li><strong>Played (raise):</strong> ${formatOneDecimal(stats.raisePct)} (${stats.playedCombos} of 1,326 combos)</li>
            <li><strong>Fold:</strong> ${formatOneDecimal(stats.foldPct)} (${stats.foldCombos} of 1,326 combos)</li>
            <li><strong>Hand classes:</strong> ${stats.pureRaiseHands} always raise, ${stats.mixedHands} mixed, ${169 - stats.pureRaiseHands - stats.mixedHands} fold</li>
            <li><strong>Close hands:</strong> ${stats.closeHands} hands within 0.05bb between raising and folding</li>
          </ul>

          <div class="note-box">
            ${reviewParagraph}
            <p>
              Computed with a simplified preflop model assuming 5% rake capped at 3bb and no ante.
              <a href="/learn-poker/how-the-charts-were-made/">Read how the charts were made</a>.
            </p>
            <p>
              New to range charts? <a href="/learn-poker/chart/">How to read a chart</a>,
              <a href="/learn-poker/seats/">seats and acting order</a>, or the
              <a href="/learn-poker/glossary/">poker glossary</a>.
            </p>
          </div>
        </aside>
      </div>

      <section aria-labelledby="neighbors-heading">
        <h2 id="neighbors-heading">Other seats${isSixMax ? ' and raise sizes' : ''} (${isSixMax ? '6-player' : '9-player'} 100bb)</h2>
        <ul class="link-grid">
          ${neighborLinks.join('\n          ')}
          ${otherSizeLinks.join('\n          ')}
        </ul>
      </section>
${matchingSection}`;

  const dataAttrs = ` data-chart-id="${escapeHtml(chart.id)}" data-played-pct="${stats.playedPct.toFixed(2)}" data-raise-pct="${stats.raisePct.toFixed(2)}" data-fold-pct="${stats.foldPct.toFixed(2)}"`;

  return {
    path: canonicalPath,
    html: pageShell({
      title,
      description,
      canonicalPath,
      crumbs: [
        { label: 'Home', href: '/' },
        { label: 'Charts', href: '/charts/' },
        { label: isSixMax ? '6-player 100bb' : '9-player 100bb', href: isSixMax ? '/charts/6max/' : '/charts/9max/' },
        { label: isSixMax ? `${chart.heroSeat} open (${chart.openSizeBb}bb)` : `${chart.heroSeat} open` },
      ],
      bodyHtml,
      dataAttrs,
    }),
  };
}

function buildVsRaisePage(chart, sixMax, readyVsRaise) {
  const stats = computeVsRaiseTotals(chart);
  const canonicalPath = vsRaiseChartPath(chart);
  const isFacingOpen = chart.situation === 'facing-open';
  const spotShort = isFacingOpen
    ? `${chart.heroSeat} vs ${chart.villainSeat} open`
    : `${chart.heroSeat} vs ${chart.villainSeat} 3-bet`;
  const spotLong = isFacingOpen
    ? `${chart.heroSeat} facing ${chart.villainSeat} open (2.5bb)`
    : `${chart.heroSeat} facing ${chart.villainSeat} three-bet`;

  const title = `6-max ${spotShort} (100bb) | GTO Libre`;
  const description = `Six-player 100bb chart for ${spotLong}. Plays ${formatOneDecimal(stats.playedPct)} of range (in review). Free to use.`;
  const h1 = `Six-player ${spotLong} (100bb)`;

  const barHtml = renderMixedSegments([
    { kind: 'allin', pct: stats.allinPct },
    { kind: 'raise', pct: stats.raisePct },
    { kind: 'call', pct: stats.callPct },
    { kind: 'fold', pct: stats.foldPct },
  ]);

  const sameSituationPeers = readyVsRaise
    .filter((c) => c.situation === chart.situation && c.id !== chart.id && (c.heroSeat === chart.heroSeat || c.villainSeat === chart.villainSeat))
    .slice(0, 8)
    .map((c) => {
      const s = computeVsRaiseTotals(c);
      const label = isFacingOpen ? `${c.heroSeat} vs ${c.villainSeat} open` : `${c.heroSeat} vs ${c.villainSeat} three-bet`;
      return `<li><a class="link-card" href="${vsRaiseChartPath(c)}"><span>${escapeHtml(label)}</span><span class="link-card-meta">Plays ${formatOneDecimal(s.playedPct)} (in review)</span></a></li>`;
    });

  const relatedOpenSeat = isFacingOpen ? chart.villainSeat : chart.heroSeat;
  const openChart = sixMax.charts.find((c) => c.heroSeat === relatedOpenSeat && c.openSizeBb === 2.5);
  const openLinkHtml = openChart
    ? `<li><a class="link-card" href="${openingChartPath(openChart)}"><span>${escapeHtml(relatedOpenSeat)} opening range (2.5bb)</span><span class="link-card-meta">Raises ${formatOneDecimal(computeOpeningTotals(openChart).raisePct)} (in review)</span></a></li>`
    : '';

  const oppositeChart = readyVsRaise.find((c) =>
    isFacingOpen
      ? c.situation === 'facing-3bet' && c.heroSeat === chart.villainSeat && c.villainSeat === chart.heroSeat
      : c.situation === 'facing-open' && c.heroSeat === chart.villainSeat && c.villainSeat === chart.heroSeat,
  );
  const oppositeLinkHtml = oppositeChart
    ? `<li><a class="link-card" href="${vsRaiseChartPath(oppositeChart)}"><span>${escapeHtml(oppositeChart.heroSeat)} vs ${escapeHtml(oppositeChart.villainSeat)} ${isFacingOpen ? 'three-bet' : 'open'}</span><span class="link-card-meta">Plays ${formatOneDecimal(computeVsRaiseTotals(oppositeChart).playedPct)} (in review)</span></a></li>`
    : '';

  const legendItems = [];
  if (stats.allinPct >= 0.05) {
    legendItems.push(`<li><span class="swatch swatch-allin" aria-hidden="true"></span>${escapeHtml(chart.allinLabel ?? 'All-in')}</li>`);
  }
  if (stats.raisePct >= 0.05) {
    legendItems.push(`<li><span class="swatch swatch-raise" aria-hidden="true"></span>${escapeHtml(chart.raiseLabel ?? 'Raise')}</li>`);
  }
  if (stats.callPct >= 0.05) {
    legendItems.push(`<li><span class="swatch swatch-call" aria-hidden="true"></span>${escapeHtml(chart.callLabel ?? 'Call')}</li>`);
  }
  legendItems.push(`<li><span class="swatch swatch-fold" aria-hidden="true"></span>Fold</li>`);
  if (stats.inRangeHands < 169) {
    legendItems.push(`<li><span class="swatch swatch-oor" aria-hidden="true"></span>Not in range</li>`);
  }
  if (stats.closeHands > 0) {
    legendItems.push(`<li><span class="swatch swatch-close" aria-hidden="true"></span>Close decision (within 0.05bb)</li>`);
  }

  const bodyHtml = `      <h1>${escapeHtml(h1)}</h1>
      <p class="lede">
        ${escapeHtml(chart.summaryNote)}
      </p>

      <div class="badge-row">
        <span class="chip">6-player cash</span>
        <span class="chip">100bb stacks</span>
        <span class="chip chip-review">In review</span>
      </div>

      <div class="cta-row">
        <a class="btn-primary" href="/#/learn/raise/${escapeHtml(chart.id)}">Open interactive chart in GTO Libre</a>
        <a class="btn-quiet" href="/#/practice/spot/${escapeHtml(chart.id)}">Drill this spot</a>
      </div>

      <div class="chart-layout">
        <section class="matrix-card" aria-labelledby="grid-heading">
          <h2 id="grid-heading">13 by 13 starting hand chart</h2>
          <div class="matrix-tray">
            <table class="hand-grid" aria-label="${escapeHtml(h1)}">
              <tbody>
                ${renderVsRaiseGrid(chart)}
              </tbody>
            </table>
          </div>
          <ul class="legend" aria-label="Chart legend">
            ${legendItems.join('\n            ')}
          </ul>
        </section>

        <aside class="panel" aria-labelledby="totals-heading">
          <h2 id="totals-heading">Action totals</h2>
          <p class="stat-headline">${formatOneDecimal(stats.playedPct)} played</p>
          <p class="stat-sub">Of ${stats.heroCombos} combinations reaching this spot (${formatOneDecimal(stats.heroPctOf1326)} of all starting hands).</p>

          <div class="share-bar" role="img" aria-label="Played ${Math.round(stats.playedPct)} percent, fold ${Math.round(stats.foldPct)} percent">
            ${barHtml}
          </div>

          <ul class="stat-list">
            ${stats.allinPct >= 0.05 ? `<li><strong>${escapeHtml(chart.allinLabel ?? 'All-in')}:</strong> ${formatOneDecimal(stats.allinPct)}</li>` : ''}
            ${stats.raisePct >= 0.05 ? `<li><strong>${escapeHtml(chart.raiseLabel ?? 'Raise')}:</strong> ${formatOneDecimal(stats.raisePct)}</li>` : ''}
            <li><strong>${escapeHtml(chart.callLabel ?? 'Call')}:</strong> ${formatOneDecimal(stats.callPct)}</li>
            <li><strong>Fold:</strong> ${formatOneDecimal(stats.foldPct)}</li>
            <li><strong>Close hands:</strong> ${stats.closeHands} in-range hands within 0.05bb between top actions</li>
          </ul>

          <div class="note-box">
            <p>
              <strong>In review:</strong> these charts are from a solve that is still being checked, and some hands will change.
            </p>
            <p>
              Computed with a simplified preflop model (5% rake capped at 3bb, 39 sample flops, no ante).
              <a href="/learn-poker/how-the-charts-were-made/">Read how the charts were made</a>.
            </p>
            <p>
              New to range charts? <a href="/learn-poker/chart/">How to read a chart</a>,
              <a href="/learn-poker/seats/">seats and acting order</a>, or the
              <a href="/learn-poker/glossary/">poker glossary</a>.
            </p>
          </div>
        </aside>
      </div>

      <section aria-labelledby="related-heading">
        <h2 id="related-heading">Related charts</h2>
        <ul class="link-grid">
          ${openLinkHtml}
          ${oppositeLinkHtml}
          ${sameSituationPeers.join('\n          ')}
        </ul>
      </section>`;

  const dataAttrs = ` data-chart-id="${escapeHtml(chart.id)}" data-played-pct="${stats.playedPct.toFixed(2)}" data-allin-pct="${stats.allinPct.toFixed(2)}" data-raise-pct="${stats.raisePct.toFixed(2)}" data-call-pct="${stats.callPct.toFixed(2)}" data-fold-pct="${stats.foldPct.toFixed(2)}"`;

  return {
    path: canonicalPath,
    html: pageShell({
      title,
      description,
      canonicalPath,
      crumbs: [
        { label: 'Home', href: '/' },
        { label: 'Charts', href: '/charts/' },
        { label: '6-player 100bb', href: '/charts/6max/' },
        { label: spotShort },
      ],
      bodyHtml,
      dataAttrs,
    }),
  };
}

function buildSixMaxSections(sixMax, readyVsRaise) {
  const openSections = [2.5, 2, 3].map((size) => {
    const items = SIX_MAX_SEATS.map((seat) => {
      const c = sixMax.charts.find((x) => x.heroSeat === seat && x.openSizeBb === size);
      const s = computeOpeningTotals(c);
      return `<li><a class="link-card" href="${openingChartPath(c)}"><span>${escapeHtml(seat)} open to ${size}bb${size === 2.5 ? ' (in review)' : ''}</span><span class="link-card-meta">Raises ${formatOneDecimal(s.raisePct)} (${s.playedCombos} combos)</span></a></li>`;
    });
    return `<h3>Raise to ${size}bb${size === 2.5 ? ' (in review)' : ''}</h3>\n        <ul class="link-grid">\n          ${items.join('\n          ')}\n        </ul>`;
  });

  const facingOpenItems = readyVsRaise
    .filter((c) => c.situation === 'facing-open')
    .map((c) => {
      const s = computeVsRaiseTotals(c);
      return `<li><a class="link-card" href="${vsRaiseChartPath(c)}"><span>${escapeHtml(c.heroSeat)} vs ${escapeHtml(c.villainSeat)} open</span><span class="link-card-meta">Plays ${formatOneDecimal(s.playedPct)} (in review)</span></a></li>`;
    });

  const facing3betItems = readyVsRaise
    .filter((c) => c.situation === 'facing-3bet')
    .map((c) => {
      const s = computeVsRaiseTotals(c);
      return `<li><a class="link-card" href="${vsRaiseChartPath(c)}"><span>${escapeHtml(c.heroSeat)} vs ${escapeHtml(c.villainSeat)} three-bet</span><span class="link-card-meta">Continues ${formatOneDecimal(s.playedPct)} (in review)</span></a></li>`;
    });

  return { openSections, facingOpenItems, facing3betItems };
}

function buildNineMaxItems(nineMax) {
  return nineMax.charts.map((c) => {
    const s = computeOpeningTotals(c);
    return `<li><a class="link-card" href="${openingChartPath(c)}"><span>${escapeHtml(c.heroSeat)} open (${c.openSizeBb}bb)</span><span class="link-card-meta">Raises ${formatOneDecimal(s.raisePct)} (${s.playedCombos} combos)</span></a></li>`;
  });
}

function buildIndexPages(sixMax, nineMax, readyVsRaise) {
  const { openSections, facingOpenItems, facing3betItems } = buildSixMaxSections(sixMax, readyVsRaise);
  const nineMaxItems = buildNineMaxItems(nineMax);
  const totalReady = sixMax.charts.length + nineMax.charts.length + readyVsRaise.length;

  const mainIndex = {
    path: '/charts/',
    html: pageShell({
      title: 'Free poker preflop charts (6-max and 9-max) | GTO Libre',
      description: `Browse ${totalReady} free 100bb cash preflop charts for six-player and nine-player tables, including facing-a-raise charts in review. No account needed.`,
      canonicalPath: '/charts/',
      crumbs: [{ label: 'Home', href: '/' }, { label: 'Charts' }],
      bodyHtml: `      <h1>Free poker preflop charts (100bb cash)</h1>
      <p class="lede">
        ${totalReady} ready preflop charts from GTO Libre for six-player and nine-player 100 big blind cash tables.
        Every chart is generated from the same solver data the app uses, with no account needed.
      </p>
      <div class="cta-row">
        <a class="btn-primary" href="/#/learn">Open interactive chart viewer</a>
        <a class="btn-quiet" href="/#/practice">Start a practice drill</a>
      </div>
      <section aria-labelledby="six-open-heading">
        <h2 id="six-open-heading"><a href="/charts/6max/">Six-player opening charts (15 charts)</a></h2>
        ${openSections.join('\n        ')}
      </section>
      <section aria-labelledby="nine-open-heading">
        <h2 id="nine-open-heading"><a href="/charts/9max/">Nine-player opening charts (8 charts)</a></h2>
        <ul class="link-grid">
          ${nineMaxItems.join('\n          ')}
        </ul>
      </section>
      <section aria-labelledby="vs-raise-heading">
        <h2 id="vs-raise-heading">Six-player facing a raise and three-bet charts (30 charts, in review)</h2>
        <div class="note-box">
          <p><strong>In review:</strong> all 30 facing-a-raise and facing-a-three-bet charts come from a solve that is still being checked, and some hands will change. Fifteen four-bet all-in charts are held back and not published here.</p>
        </div>
        <h3>Facing an open (15 charts)</h3>
        <ul class="link-grid">
          ${facingOpenItems.join('\n          ')}
        </ul>
        <h3>Facing a three-bet (15 charts)</h3>
        <ul class="link-grid">
          ${facing3betItems.join('\n          ')}
        </ul>
      </section>`,
    }),
  };

  const sixMaxIndex = {
    path: '/charts/6max/',
    html: pageShell({
      title: '6-max 100bb poker preflop charts | GTO Libre',
      description: '45 free six-player 100bb cash preflop charts: 15 opening ranges (2bb, 2.5bb, 3bb) and 30 facing-a-raise and three-bet charts (in review).',
      canonicalPath: '/charts/6max/',
      crumbs: [{ label: 'Home', href: '/' }, { label: 'Charts', href: '/charts/' }, { label: '6-player 100bb' }],
      bodyHtml: `      <h1>Six-player 100bb poker preflop charts</h1>
      <p class="lede">
        15 opening charts across three raise sizes and 30 facing-a-raise and facing-a-three-bet charts (in review) for six-player 100 big blind cash games.
      </p>
      <div class="cta-row">
        <a class="btn-primary" href="/#/learn">Open interactive chart viewer</a>
        <a class="btn-quiet" href="/charts/9max/">See nine-player charts</a>
      </div>
      <section aria-labelledby="six-open-heading">
        <h2 id="six-open-heading">Opening charts (15 charts)</h2>
        ${openSections.join('\n        ')}
      </section>
      <section aria-labelledby="vs-raise-heading">
        <h2 id="vs-raise-heading">Facing a raise and three-bet charts (30 charts, in review)</h2>
        <div class="note-box">
          <p><strong>In review:</strong> these 30 charts come from a solve that is still being checked, and some hands will change.</p>
        </div>
        <h3>Facing an open (15 charts)</h3>
        <ul class="link-grid">
          ${facingOpenItems.join('\n          ')}
        </ul>
        <h3>Facing a three-bet (15 charts)</h3>
        <ul class="link-grid">
          ${facing3betItems.join('\n          ')}
        </ul>
      </section>`,
    }),
  };

  const nineMaxIndex = {
    path: '/charts/9max/',
    html: pageShell({
      title: '9-max 100bb poker preflop charts | GTO Libre',
      description: '8 free nine-player 100bb cash opening range charts from UTG through the small blind. Free to use, no account needed.',
      canonicalPath: '/charts/9max/',
      crumbs: [{ label: 'Home', href: '/' }, { label: 'Charts', href: '/charts/' }, { label: '9-player 100bb' }],
      bodyHtml: `      <h1>Nine-player 100bb poker preflop charts</h1>
      <p class="lede">
        Eight opening charts from under the gun through the small blind for nine-player 100 big blind cash games.
      </p>
      <div class="cta-row">
        <a class="btn-primary" href="/#/learn">Open interactive chart viewer</a>
        <a class="btn-quiet" href="/charts/6max/">See six-player charts</a>
      </div>
      <section aria-labelledby="nine-open-heading">
        <h2 id="nine-open-heading">Opening charts (8 charts)</h2>
        <ul class="link-grid">
          ${nineMaxItems.join('\n          ')}
        </ul>
      </section>`,
    }),
  };

  return [mainIndex, sixMaxIndex, nineMaxIndex];
}

export function loadReadyChartData(dataDir = DATA_DIR) {
  const sixMax = JSON.parse(readFileSync(join(dataDir, 'preflop/cash-6max-100bb.json'), 'utf8'));
  const nineMax = JSON.parse(readFileSync(join(dataDir, 'preflop/cash-9max-100bb.json'), 'utf8'));
  const vsRaiseData = JSON.parse(readFileSync(join(dataDir, 'vs-raise/cash-6max-100bb-vs-raise-2.5.json'), 'utf8'));
  const vsRaiseStatus = JSON.parse(readFileSync(join(dataDir, 'vs-raise/cash-6max-100bb-vs-raise-2.5.status.json'), 'utf8'));

  if (sixMax.isDevPlaceholder || nineMax.isDevPlaceholder) {
    throw new Error('Refusing to generate static chart pages from dev placeholder data.');
  }

  const readyVsRaise = vsRaiseData.charts.filter((c) => vsRaiseStatus.charts[c.id]?.ready === true);
  return { sixMax, nineMax, readyVsRaise, vsRaiseData, vsRaiseStatus };
}

export function generateChartPages(distDir, dataDir = DATA_DIR) {
  const { sixMax, nineMax, readyVsRaise } = loadReadyChartData(dataDir);

  const chartsRoot = join(distDir, 'charts');
  mkdirSync(chartsRoot, { recursive: true });
  writeFileSync(join(chartsRoot, 'charts.css'), buildChartsCss(), 'utf8');

  const pages = [
    ...buildIndexPages(sixMax, nineMax, readyVsRaise),
    ...sixMax.charts.map((c) => buildOpeningPage(c, sixMax, nineMax, readyVsRaise)),
    ...nineMax.charts.map((c) => buildOpeningPage(c, sixMax, nineMax, readyVsRaise)),
    ...readyVsRaise.map((c) => buildVsRaisePage(c, sixMax, readyVsRaise)),
  ];

  for (const page of pages) {
    const relDir = page.path.replace(/^\/|\/$/g, '');
    const outDir = join(distDir, relDir);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'index.html'), page.html, 'utf8');
  }

  return pages.map((p) => p.path);
}
