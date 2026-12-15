import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_ORIGIN } from './sitemap.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, '..');
const DOCS_DIR = resolve(APP_DIR, '../docs');
const BASICS_DIR = join(APP_DIR, 'src/content/basics');
const LICENSE_URL = 'https://github.com/foreign99/open-gto/blob/main/LICENSE';

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderInlineMarkdown(text) {
  let out = escapeHtml(text);
  out = out.replace(/\[([^\]]+)\]\(\.\.\/LICENSE\)/g, `<a href="${LICENSE_URL}">$1</a>`);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return out;
}

/** Converts docs/how-the-charts-were-made.md into clean semantic HTML without inline styles. */
export function markdownToHtml(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') {
      i += 1;
      continue;
    }

    // Skip top H1 (the page template renders its own H1).
    if (line.startsWith('# ')) {
      i += 1;
      continue;
    }

    if (line.startsWith('```')) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(escapeHtml(lines[i]));
        i += 1;
      }
      i += 1;
      out.push(`<pre class="doc-pre"><code>${codeLines.join('\n')}</code></pre>`);
      continue;
    }

    if (line.startsWith('### ')) {
      out.push(`<h3>${renderInlineMarkdown(line.slice(4).trim())}</h3>`);
      i += 1;
      continue;
    }

    if (line.startsWith('## ')) {
      out.push(`<h2>${renderInlineMarkdown(line.slice(3).trim())}</h2>`);
      i += 1;
      continue;
    }

    if (line.startsWith('> ')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].startsWith('> ')) {
        quoteLines.push(renderInlineMarkdown(lines[i].slice(2).trim()));
        i += 1;
      }
      out.push(`<div class="note-box"><p>${quoteLines.join(' ')}</p></div>`);
      continue;
    }

    if (line.startsWith('- ')) {
      const items = [];
      while (i < lines.length && lines[i].startsWith('- ')) {
        items.push(`<li>${renderInlineMarkdown(lines[i].slice(2).trim())}</li>`);
        i += 1;
      }
      out.push(`<ul class="prose-list">${items.join('')}</ul>`);
      continue;
    }

    if (line.startsWith('|') && i + 1 < lines.length && /^\|[\s:-]+\|/.test(lines[i + 1])) {
      const parseRow = (row) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => renderInlineMarkdown(cell.trim()));
      const headers = parseRow(line);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].startsWith('|')) {
        bodyRows.push(parseRow(lines[i]));
        i += 1;
      }
      const thead = `<thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${bodyRows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>`;
      out.push(`<div class="table-wrap"><table class="data-table">${thead}${tbody}</table></div>`);
      continue;
    }

    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].startsWith('#') &&
      !lines[i].startsWith('- ') &&
      !lines[i].startsWith('> ') &&
      !lines[i].startsWith('```') &&
      !lines[i].startsWith('|')
    ) {
      paraLines.push(renderInlineMarkdown(lines[i].trim()));
      i += 1;
    }
    out.push(`<p>${paraLines.join(' ')}</p>`);
  }

  return out.join('\n      ');
}

function buildFaqJsonLd(faqs) {
  const payload = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: a,
      },
    })),
  };
  return `    <script type="application/ld+json">\n${JSON.stringify(payload, null, 2)}\n    </script>`;
}

function renderFaqSection(faqs) {
  const items = faqs
    .map(
      ({ q, a }) =>
        `<div class="faq-item"><dt>${escapeHtml(q)}</dt><dd>${escapeHtml(a)}</dd></div>`,
    )
    .join('\n          ');
  return `      <section aria-labelledby="faq-heading">
        <h2 id="faq-heading">Common questions</h2>
        <dl class="faq-list">
          ${items}
        </dl>
      </section>`;
}

function learnPageShell({ title, description, canonicalPath, crumbs, bodyHtml, faqs = [] }) {
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;
  const crumbsHtml = crumbs
    .map((c, idx) =>
      idx === crumbs.length - 1
        ? `<li aria-current="page">${escapeHtml(c.label)}</li>`
        : `<li><a href="${escapeHtml(c.href)}">${escapeHtml(c.label)}</a></li>`,
    )
    .join('');

  const faqScript = faqs.length > 0 ? `\n${buildFaqJsonLd(faqs)}` : '';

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
    <meta property="og:type" content="article" />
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
    <link rel="stylesheet" href="/charts/charts.css" />${faqScript}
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
    <main class="page">
      <ol class="crumbs" aria-label="Breadcrumb">${crumbsHtml}</ol>
${bodyHtml}
      <footer class="site-footer">
        <p>GTO Libre is a free poker study tool for use away from the table. No account needed. <a href="/charts/">Browse all preflop charts</a>.</p>
      </footer>
    </main>
  </body>
</html>
`;
}

function buildLessonFaqs(lesson) {
  return (lesson.questions?.pool ?? [])
    .filter((q) => q.kind === 'choice' && q.ask && q.why)
    .map((q) => ({ q: q.ask, a: q.why }));
}

function buildSeatsPage(seatsLesson) {
  const stepsHtml = seatsLesson.steps
    .map(
      (step) =>
        `      <section class="prose-section">
        <h2>${escapeHtml(step.heading)}</h2>
        <p>${escapeHtml(step.text)}</p>
      </section>`,
    )
    .join('\n');

  const faqs = buildLessonFaqs(seatsLesson);

  const bodyHtml = `      <h1>${escapeHtml(seatsLesson.title)}</h1>
      <p class="lede">${escapeHtml(seatsLesson.idea)} About ${seatsLesson.minutes} minutes to read, or try the interactive version in GTO Libre.</p>
      <div class="cta-row">
        <a class="btn-primary" href="/#/basics/seats">Take the interactive lesson</a>
        <a class="btn-quiet" href="/learn-poker/chart/">Next: How to read a chart</a>
      </div>
      <article class="prose">
${stepsHtml}
      </article>
${renderFaqSection(faqs)}
      <section aria-labelledby="charts-used-heading">
        <h2 id="charts-used-heading">See how opening ranges widen by seat</h2>
        <ul class="link-grid">
          <li><a class="link-card" href="/charts/6max/utg-open-2-5bb/"><span>6-max UTG opening range (2.5bb)</span><span class="link-card-meta">Tightest seat, first to act (in review)</span></a></li>
          <li><a class="link-card" href="/charts/6max/hj-open-2-5bb/"><span>6-max HJ opening range (2.5bb)</span><span class="link-card-meta">Hijack, two seats before the button (in review)</span></a></li>
          <li><a class="link-card" href="/charts/6max/co-open-2-5bb/"><span>6-max CO opening range (2.5bb)</span><span class="link-card-meta">Cutoff, one seat before the button (in review)</span></a></li>
          <li><a class="link-card" href="/charts/6max/btn-open-2-5bb/"><span>6-max BTN opening range (2.5bb)</span><span class="link-card-meta">Button, widest late-position range (in review)</span></a></li>
          <li><a class="link-card" href="/charts/9max/lj-open/"><span>9-max LJ opening range</span><span class="link-card-meta">Lojack at a nine-player table</span></a></li>
          <li><a class="link-card" href="/learn-poker/glossary/"><span>Poker glossary</span><span class="link-card-meta">Plain definitions for every seat and chart term</span></a></li>
        </ul>
      </section>`;

  return {
    path: '/learn-poker/seats/',
    html: learnPageShell({
      title: 'Poker seat names and acting order | GTO Libre',
      description: 'Learn poker seat names (UTG, LJ, HJ, CO, BTN, SB, BB) and who acts first before and after the flop at six-player and nine-player tables.',
      canonicalPath: '/learn-poker/seats/',
      crumbs: [
        { label: 'Home', href: '/' },
        { label: 'Learn poker', href: '/learn-poker/' },
        { label: seatsLesson.title },
      ],
      bodyHtml,
      faqs,
    }),
  };
}

function buildChartLessonPage(chartLesson) {
  const stepsHtml = chartLesson.steps
    .map(
      (step) =>
        `      <section class="prose-section">
        <h2>${escapeHtml(step.heading)}</h2>
        <p>${escapeHtml(step.text)}</p>
      </section>`,
    )
    .join('\n');

  const faqs = buildLessonFaqs(chartLesson);

  const bodyHtml = `      <h1>${escapeHtml(chartLesson.title)}</h1>
      <p class="lede">${escapeHtml(chartLesson.idea)} About ${chartLesson.minutes} minutes to read, or try the interactive grid exercises in GTO Libre.</p>
      <div class="cta-row">
        <a class="btn-primary" href="/#/basics/chart">Take the interactive lesson</a>
        <a class="btn-quiet" href="/charts/">Browse all 53 charts</a>
      </div>
      <article class="prose">
${stepsHtml}
      </article>
${renderFaqSection(faqs)}
      <section aria-labelledby="charts-used-heading">
        <h2 id="charts-used-heading">Practice reading real charts</h2>
        <ul class="link-grid">
          <li><a class="link-card" href="/charts/6max/utg-open-2-5bb/"><span>6-max UTG opening range (2.5bb)</span><span class="link-card-meta">Tight early-position grid (in review)</span></a></li>
          <li><a class="link-card" href="/charts/6max/co-open-2-5bb/"><span>6-max CO opening range (2.5bb)</span><span class="link-card-meta">Cutoff grid with mixed and close hands (in review)</span></a></li>
          <li><a class="link-card" href="/charts/6max/btn-open-2-5bb/"><span>6-max BTN opening range (2.5bb)</span><span class="link-card-meta">Wide button opening range (in review)</span></a></li>
          <li><a class="link-card" href="/charts/6max/bb-vs-btn-facing-open/"><span>6-max BB vs BTN facing open</span><span class="link-card-meta">Facing-a-raise chart with call and three-bet (in review)</span></a></li>
          <li><a class="link-card" href="/learn-poker/seats/"><span>Previous: Seats and who acts when</span><span class="link-card-meta">Seat names and preflop/postflop order</span></a></li>
          <li><a class="link-card" href="/learn-poker/how-the-charts-were-made/"><span>How the charts were made</span><span class="link-card-meta">Solver method, flop samples, and limits</span></a></li>
        </ul>
      </section>`;

  return {
    path: '/learn-poker/chart/',
    html: learnPageShell({
      title: 'How to read a poker range chart | GTO Libre',
      description: 'Learn how to read a 13 by 13 poker range chart: pairs, suited and offsuit hands, mixed frequencies, and close-decision marks. Free to use.',
      canonicalPath: '/learn-poker/chart/',
      crumbs: [
        { label: 'Home', href: '/' },
        { label: 'Learn poker', href: '/learn-poker/' },
        { label: chartLesson.title },
      ],
      bodyHtml,
      faqs,
    }),
  };
}

function buildHowMadePage(markdown) {
  const articleHtml = markdownToHtml(markdown);

  const bodyHtml = `      <h1>How the charts were made</h1>
      <p class="lede">
        What the GTO Libre preflop charts are, how they were computed with open-source solvers, what went wrong during calibration, and where the simplified model is still weak.
      </p>
      <div class="cta-row">
        <a class="btn-primary" href="/charts/">Browse all 53 charts</a>
        <a class="btn-quiet" href="/#/about">About page in the app</a>
      </div>
      <article class="prose">
      ${articleHtml}
      </article>
      <section aria-labelledby="explore-charts-heading">
        <h2 id="explore-charts-heading">Charts built from this solve</h2>
        <ul class="link-grid">
          <li><a class="link-card" href="/charts/6max/"><span>Six-player 100bb charts</span><span class="link-card-meta">15 opening charts and 30 facing-a-raise charts (in review)</span></a></li>
          <li><a class="link-card" href="/charts/9max/"><span>Nine-player 100bb charts</span><span class="link-card-meta">8 opening charts from UTG to SB</span></a></li>
          <li><a class="link-card" href="/learn-poker/chart/"><span>How to read a chart</span><span class="link-card-meta">Grid layout, mixed cells, and close dots</span></a></li>
          <li><a class="link-card" href="/learn-poker/glossary/"><span>Poker glossary</span><span class="link-card-meta">Definitions for GTO, equity, realization, and more</span></a></li>
        </ul>
      </section>`;

  return {
    path: '/learn-poker/how-the-charts-were-made/',
    html: learnPageShell({
      title: 'How the GTO Libre poker charts were made | GTO Libre',
      description: 'How GTO Libre computed its six-player and nine-player 100bb poker charts, calibration rounds, flop samples, checks, and known limits.',
      canonicalPath: '/learn-poker/how-the-charts-were-made/',
      crumbs: [
        { label: 'Home', href: '/' },
        { label: 'Learn poker', href: '/learn-poker/' },
        { label: 'How the charts were made' },
      ],
      bodyHtml,
    }),
  };
}

const GLOSSARY_TERMS = [
  {
    term: 'Big blind (bb)',
    definition: 'The larger forced bet placed by the player two seats left of the button before cards are dealt, and the unit used to measure stacks and bet sizes.',
    linkHref: '/learn-poker/seats/',
    linkLabel: 'Seats and who acts when',
  },
  {
    term: 'Small blind (SB)',
    definition: 'The seat directly to the left of the button that posts half a big blind before the flop and acts first on every street after the flop.',
    linkHref: '/charts/6max/sb-open-2-5bb/',
    linkLabel: '6-max SB opening chart',
  },
  {
    term: 'Button (BTN)',
    definition: 'The dealer seat marked D. It acts last after the flop, which lets it play the widest late-position opening range.',
    linkHref: '/charts/6max/btn-open-2-5bb/',
    linkLabel: '6-max BTN opening chart',
  },
  {
    term: 'Cutoff (CO)',
    definition: 'The seat one place to the right of the button.',
    linkHref: '/charts/6max/co-open-2-5bb/',
    linkLabel: '6-max CO opening chart',
  },
  {
    term: 'Hijack (HJ)',
    definition: 'The seat two places to the right of the button.',
    linkHref: '/charts/6max/hj-open-2-5bb/',
    linkLabel: '6-max HJ opening chart',
  },
  {
    term: 'Lojack (LJ)',
    definition: 'One seat before the hijack at a nine-player table.',
    linkHref: '/charts/9max/lj-open/',
    linkLabel: '9-max LJ opening chart',
  },
  {
    term: 'Under the gun (UTG)',
    definition: 'The seat directly to the left of the big blind. It acts first before the flop and opens the fewest hands because every other player is still to act.',
    linkHref: '/charts/6max/utg-open-2-5bb/',
    linkLabel: '6-max UTG opening chart',
  },
  {
    term: 'In position',
    definition: 'Acting after your opponent on the flop, turn, and river, so you see what they do before you choose.',
    linkHref: '/learn-poker/seats/',
    linkLabel: 'Seats and who acts when',
  },
  {
    term: 'Open (opening raise)',
    definition: 'Raising first in before the flop when every player before you has folded.',
    linkHref: '/charts/',
    linkLabel: 'All opening charts',
  },
  {
    term: 'Limping',
    definition: 'Calling only the big blind preflop when nobody has raised yet. The GTO Libre opening model does not allow limping.',
    linkHref: '/learn-poker/how-the-charts-were-made/',
    linkLabel: 'How the charts were made',
  },
  {
    term: 'Three-bet',
    definition: 'A re-raise over an opening raise before the flop (the big blind is the first bet, the open is the second, and the re-raise is the third).',
    linkHref: '/charts/6max/bb-vs-btn-facing-open/',
    linkLabel: 'BB vs BTN facing open chart',
  },
  {
    term: 'Range',
    definition: 'The full set of starting hands a player chooses an action with in a given spot, drawn as a 13 by 13 grid of the 169 starting hand classes.',
    linkHref: '/learn-poker/chart/',
    linkLabel: 'How to read a chart',
  },
  {
    term: 'Suited and offsuit',
    definition: 'Suited hands (marked s, above the grid diagonal) share one suit and have 4 combinations each. Offsuit hands (marked o, below the diagonal) have different suits and 12 combinations each.',
    linkHref: '/learn-poker/chart/',
    linkLabel: 'How to read a chart',
  },
  {
    term: 'Mixed strategy',
    definition: 'A hand where the solver splits between two or more actions (such as raising some of the time and folding the rest) because those choices have nearly equal value.',
    linkHref: '/learn-poker/chart/',
    linkLabel: 'How to read a chart',
  },
  {
    term: 'Close decision',
    definition: 'A hand marked with a small white dot on GTO Libre charts where the top two actions are within 0.05 big blinds of each other, so either choice costs very little.',
    linkHref: '/learn-poker/chart/',
    linkLabel: 'How to read a chart',
  },
  {
    term: 'GTO (game theory optimal)',
    definition: 'A strategy for every player where no player can gain by changing only their own play. Between two players it cannot lose on average.',
    linkHref: '/learn-poker/how-the-charts-were-made/',
    linkLabel: 'How the charts were made',
  },
  {
    term: 'Equity and realization',
    definition: 'Equity is a hand\'s chance of winning if the remaining cards were dealt with no more betting. Realization is the share of that equity the hand actually collects in real play.',
    linkHref: '/learn-poker/how-the-charts-were-made/',
    linkLabel: 'How the charts were made',
  },
  {
    term: 'Rake',
    definition: 'The fee the card room keeps from each pot. GTO Libre charts assume 5% rake capped at 3 big blinds, taken only when a flop is dealt.',
    linkHref: '/learn-poker/how-the-charts-were-made/',
    linkLabel: 'How the charts were made',
  },
];

function buildGlossaryPage() {
  const termsHtml = GLOSSARY_TERMS.map(
    (item) =>
      `        <div class="glossary-item">
          <dt>${escapeHtml(item.term)}</dt>
          <dd>${escapeHtml(item.definition)} <a href="${escapeHtml(item.linkHref)}">${escapeHtml(item.linkLabel)}</a>.</dd>
        </div>`,
  ).join('\n');

  const bodyHtml = `      <h1>Poker range and GTO glossary</h1>
      <p class="lede">
        Plain-language definitions for the seat names, chart labels, and solver terms used across GTO Libre.
      </p>
      <div class="cta-row">
        <a class="btn-primary" href="/charts/">Browse all 53 charts</a>
        <a class="btn-quiet" href="/learn-poker/">All learning guides</a>
      </div>
      <dl class="glossary-list">
${termsHtml}
      </dl>`;

  return {
    path: '/learn-poker/glossary/',
    html: learnPageShell({
      title: 'Poker range and GTO glossary | GTO Libre',
      description: 'Plain definitions for poker seat names, opening raises, three-bets, ranges, mixed strategies, big blinds, equity, and GTO terms.',
      canonicalPath: '/learn-poker/glossary/',
      crumbs: [
        { label: 'Home', href: '/' },
        { label: 'Learn poker', href: '/learn-poker/' },
        { label: 'Glossary' },
      ],
      bodyHtml,
    }),
  };
}

function buildLearningIndexPage(seatsLesson, chartLesson) {
  const bodyHtml = `      <h1>Learn poker preflop charts and basics</h1>
      <p class="lede">
        Plain-language guides to table positions, reading 13 by 13 range charts, poker glossary terms, and how GTO Libre computes its charts. Free to use, no account needed.
      </p>
      <div class="cta-row">
        <a class="btn-primary" href="/#/basics">Start interactive basics in GTO Libre</a>
        <a class="btn-quiet" href="/charts/">Browse all 53 charts</a>
      </div>
      <section aria-labelledby="guides-heading">
        <h2 id="guides-heading">Guides and reference</h2>
        <ul class="link-grid">
          <li><a class="link-card" href="/learn-poker/seats/"><span>${escapeHtml(seatsLesson.title)}</span><span class="link-card-meta">${escapeHtml(seatsLesson.idea)}</span></a></li>
          <li><a class="link-card" href="/learn-poker/chart/"><span>${escapeHtml(chartLesson.title)}</span><span class="link-card-meta">${escapeHtml(chartLesson.idea)}</span></a></li>
          <li><a class="link-card" href="/learn-poker/glossary/"><span>Poker range and GTO glossary</span><span class="link-card-meta">${GLOSSARY_TERMS.length} plain definitions linked to charts and lessons</span></a></li>
          <li><a class="link-card" href="/learn-poker/how-the-charts-were-made/"><span>How the charts were made</span><span class="link-card-meta">Solver method, flop calibration, checks, and limits</span></a></li>
        </ul>
      </section>
      <section aria-labelledby="start-charts-heading">
        <h2 id="start-charts-heading">Popular starting charts</h2>
        <ul class="link-grid">
          <li><a class="link-card" href="/charts/6max/utg-open-2-5bb/"><span>6-max UTG opening range (2.5bb)</span><span class="link-card-meta">First to act at six-player 100bb (in review)</span></a></li>
          <li><a class="link-card" href="/charts/6max/btn-open-2-5bb/"><span>6-max BTN opening range (2.5bb)</span><span class="link-card-meta">Button opening range at 100bb (in review)</span></a></li>
          <li><a class="link-card" href="/charts/6max/bb-vs-btn-facing-open/"><span>6-max BB vs BTN facing open</span><span class="link-card-meta">Big blind defense against button open (in review)</span></a></li>
          <li><a class="link-card" href="/charts/9max/utg-open/"><span>9-max UTG opening range</span><span class="link-card-meta">First to act at a nine-player table</span></a></li>
        </ul>
      </section>`;

  return {
    path: '/learn-poker/',
    html: learnPageShell({
      title: 'Learn poker preflop charts and basics | GTO Libre',
      description: 'Free beginner poker guides: seat names and acting order, how to read a 13 by 13 range chart, poker glossary, and how GTO charts are made.',
      canonicalPath: '/learn-poker/',
      crumbs: [{ label: 'Home', href: '/' }, { label: 'Learn poker' }],
      bodyHtml,
    }),
  };
}

export function generateLearningPages(distDir, paths = {}) {
  const basicsDir = paths.basicsDir ?? BASICS_DIR;
  const docsDir = paths.docsDir ?? DOCS_DIR;

  const seatsLesson = JSON.parse(readFileSync(join(basicsDir, 'seats.json'), 'utf8'));
  const chartLesson = JSON.parse(readFileSync(join(basicsDir, 'chart.json'), 'utf8'));
  const howMadeMd = readFileSync(join(docsDir, 'how-the-charts-were-made.md'), 'utf8');

  const pages = [
    buildLearningIndexPage(seatsLesson, chartLesson),
    buildSeatsPage(seatsLesson),
    buildChartLessonPage(chartLesson),
    buildHowMadePage(howMadeMd),
    buildGlossaryPage(),
  ];

  for (const page of pages) {
    const relDir = page.path.replace(/^\/|\/$/g, '');
    const outDir = join(distDir, relDir);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'index.html'), page.html, 'utf8');
  }

  return pages.map((p) => p.path);
}
