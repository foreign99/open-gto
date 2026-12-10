import type { PreflopDataset } from '@schema/preflop.types';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ChartsSection } from '../src/components/about/ChartsSection';
import { EngineCredit } from '../src/components/about/EngineCredit';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import cash9Max from '../src/data/preflop/cash-9max-100bb.json';
import { asPlaceholder } from './fixtures/placeholder-dataset';

const six = cash6Max as unknown as PreflopDataset;
const nine = cash9Max as unknown as PreflopDataset;

/** The visible text of rendered markup: tags removed, entities decoded. */
function textOf(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,:])/g, '$1')
    .trim();
}

describe('About these charts with both table sizes solved', () => {
  const html = renderToStaticMarkup(createElement(ChartsSection, { datasets: [six, nine] }));
  const text = textOf(html);

  it('shows a solved block for each table size and no placeholder block', () => {
    expect(text).toContain('Six-player tables');
    expect(text).toContain('Nine-player tables');
    expect(text).not.toMatch(/placeholder/i);
    expect(html).toContain('data-testid="charts-explainer"');
    expect(html).toContain('data-testid="nine-charts-explainer"');
  });

  it('states the measured nine-player facts', () => {
    expect(text).toContain('stopped at round 6');
    expect(text).toContain('Round 5 took 207 minutes and round 6 took 181, or 527 and 517 minutes of machine time.');
    expect(text).toContain('It took 8,566 seconds, about 2.4 hours, and used at most 6.2 GB of memory.');
    expect(text).toContain('A second solve with 20,000 iterations took 17,961 seconds');
    expect(text).toContain('50.8% of the two-player flops LJ plays');
    expect(text).toContain('72.0% of the two-player flops UTG plays and 74.3% for UTG+1');
  });

  it('keeps the copy rules: no long dashes and no double hyphens', () => {
    expect(text).not.toMatch(/[–—]|--/);
  });
});

describe('the engine credit', () => {
  it('names the fork commit of each solved table size', () => {
    const text = textOf(renderToStaticMarkup(createElement(EngineCredit, { datasets: [six, nine] })));
    expect(text).toBe(
      'The opening charts were computed with cfr-poker-lab by Morten Victor Nordbye, using our public fork: the six-player charts at commit ac48c9f and the nine-player charts at commit 8b4ff34. Both projects are also AGPL.',
    );
  });

  it('says a table size still on placeholder charts is to come', () => {
    const text = textOf(renderToStaticMarkup(createElement(EngineCredit, { datasets: [six, asPlaceholder(nine)] })));
    expect(text).toContain('using our public fork: the six-player charts at commit ac48c9f.');
    expect(text).toContain('The nine-player charts will be computed the same way.');
  });
});
