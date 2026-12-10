import type { PreflopChart, PreflopDataset } from '@schema/preflop.types';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ChartNotes } from '../src/components/learn/ChartNotes';
import { CloseLegend } from '../src/components/learn/ChartLegend';
import { HandDetail, type HandSpot } from '../src/components/HandDetailSheet';
import { ResultPanel } from '../src/components/drill/DrillPlay';
import type { DrillCard } from '../src/lib/drill';
import { PreflopMatrix } from '../src/components/PreflopMatrix';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import cash9Max from '../src/data/preflop/cash-9max-100bb.json';
import mtt9Max40 from '../src/data/preflop/mtt-9max-40bb.json';
import { describeEvGap, formatBigBlinds, hasCloseHands } from '../src/lib/close-mark';
import { PlaceholderBanner } from '../src/shell/PlaceholderBanner';
import { asPlaceholder } from './fixtures/placeholder-dataset';

const six = cash6Max as unknown as PreflopDataset;
const nine = cash9Max as unknown as PreflopDataset;
const chart = (id: string): PreflopChart => six.charts.find((c) => c.id === id)!;
const BTN_3 = chart('cash-100bb-6max-BTN-open-3');
const UTG_25 = chart('cash-100bb-6max-UTG-open-2.5');

const CLOSE_NAME = 'close decision: raising and folding are within 0.05 big blinds of each other';

/** The visible text of rendered markup: tags removed, entities decoded. */
function textOf(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function matrix(props: Partial<Parameters<typeof PreflopMatrix>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(PreflopMatrix, {
      hands: BTN_3.hands,
      showExact: false,
      selectedHand: null,
      opensDialog: true,
      onSelectHand: () => {},
      ...props,
    }),
  );
}

/** The opening tag of the grid cell for one hand. */
function cellTag(html: string, hand: string): string {
  const match = new RegExp(`<[a-z]+ [^>]*data-hand="${hand}"[^>]*>`).exec(html);
  if (!match) throw new Error(`no cell for ${hand}`);
  return match[0];
}

/** Everything inside one grid cell: from its opening tag up to the next cell's. */
function cellContent(html: string, hand: string): string {
  const tag = cellTag(html, hand);
  const start = html.indexOf(tag);
  const next = html.indexOf('data-hand="', start + tag.length);
  return html.slice(start, next === -1 ? undefined : next);
}

describe('the close mark in the hand grid', () => {
  it('renders the dot inside the cell of each close hand, and in no clear cell', () => {
    const html = matrix({ closeThresholdBb: 0.05 });
    for (const hand of ['65s', '54s']) {
      expect(cellContent(html, hand), hand).toContain('class="hand-grid-close"');
    }
    for (const hand of ['AA', '72o', 'KK']) {
      expect(cellContent(html, hand), hand).not.toContain('hand-grid-close');
    }
  });

  it('draws one mark for every close hand, and names them in the cell label', () => {
    const html = matrix({ closeThresholdBb: 0.05 });
    const marks = html.match(/class="hand-grid-close"/g) ?? [];
    expect(marks).toHaveLength(BTN_3.provenance!.closeMark!.closeHandClasses);
    expect(cellTag(html, '65s')).toContain(`aria-label="Six Five suited, fold, ${CLOSE_NAME}"`);
    expect(cellTag(html, '54s')).toContain(CLOSE_NAME);
  });

  it('leaves clear hands alone', () => {
    const html = matrix({ closeThresholdBb: 0.05 });
    expect(cellTag(html, 'AA')).not.toContain('close decision');
    expect(cellTag(html, '72o')).not.toContain('close decision');
  });

  it('draws nothing unless the page asks for the marks', () => {
    const html = matrix();
    expect(html).not.toContain('hand-grid-close');
    expect(html).not.toContain('close decision');
  });

  it('shows the mark beside the percentage in the exact view', () => {
    const html = matrix({ closeThresholdBb: 0.05, showExact: true });
    expect(html.match(/class="hand-grid-close"/g)).toHaveLength(27);
    expect(cellTag(html, '65s')).toContain(`fold, raise 0%, ${CLOSE_NAME}`);
  });

  it('names the mark on a chart that is only shown, too', () => {
    const html = matrix({ closeThresholdBb: 0.05, readOnly: true });
    expect(html).toContain(`role="img" aria-label="Six Five suited, fold, ${CLOSE_NAME}"`);
  });

  it('says how many hands carry it through hasCloseHands', () => {
    expect(hasCloseHands(BTN_3.hands)).toBe(true);
    expect(hasCloseHands(nine.charts[0].hands)).toBe(true);
    expect(hasCloseHands((mtt9Max40 as unknown as PreflopDataset).charts[0].hands)).toBe(false);
  });
});

describe('the close legend', () => {
  it('explains the mark in the same words as the cells and shows a swatch', () => {
    const html = renderToStaticMarkup(createElement(CloseLegend, { thresholdBb: 0.05 }));
    expect(textOf(html)).toBe('Close decision: raising and folding are within 0.05 big blinds of each other');
    expect(html).toContain('aria-label="Close decision key"');
    expect(html).toContain('learn-close-swatch');
  });
});

describe('the chart notes', () => {
  it('shows the limits note and the named note word for word, with a way to About', () => {
    const text = textOf(renderToStaticMarkup(createElement(ChartNotes, { chart: BTN_3 })));
    expect(text).toContain(BTN_3.limitsNote);
    expect(text).toContain(BTN_3.namedNote);
    expect(text).toContain('About these charts');
  });

  it('shows only the limits note on a chart without a named note', () => {
    const html = renderToStaticMarkup(createElement(ChartNotes, { chart: UTG_25 }));
    expect(textOf(html)).toContain(UTG_25.limitsNote);
    expect(html.match(/notice-dot-info/g)).toHaveLength(1);
  });

  it('shows nothing for a chart with no notes', () => {
    const plain = { limitsNote: undefined, namedNote: undefined };
    expect(renderToStaticMarkup(createElement(ChartNotes, { chart: plain }))).toBe('');
  });
});

describe('the drill result for a close hand', () => {
  const card = (hand: string, isClose: boolean): DrillCard => ({
    id: `BTN@3:${hand}`,
    seat: 'BTN',
    format: '6max',
    openSizeBb: 3,
    raiseLabel: 'Raise to 3bb',
    hand,
    raisePct: BTN_3.hands[hand].raise,
    foldPct: BTN_3.hands[hand].fold,
    isClose,
    evGapBb: BTN_3.hands[hand].evGapBb ?? null,
    faces: [
      { rank: hand[0], suit: 's' },
      { rank: hand[1], suit: 's' },
    ],
  });
  const result = (hand: string, isClose: boolean) =>
    textOf(
      renderToStaticMarkup(
        createElement(ResultPanel, {
          reveal: { card: card(hand, isClose), answer: 'raise', grade: 'fine' },
          nextRef: { current: null },
          canShowChart: false,
          onShowChart: () => {},
          onNext: () => {},
        }),
      ),
    );

  it('says it is close, gives the gap in big blinds and no hand-type reason', () => {
    const text = result('65s', true);
    expect(text).toContain('Close decision: raising and folding are within 0.05 big blinds of each other. Either answer is fine here. Folding is worth 0.047 big blinds more than raising');
    expect(text).toContain('only just');
  });

  it('leaves a clear hand without the close lines', () => {
    const text = result('AA', false);
    expect(text).not.toContain('Close decision');
    expect(text).not.toContain('only just');
  });
});

describe('the hand detail', () => {
  const spot: HandSpot = { format: '6max', seat: 'BTN', openSizeBb: 3, raiseLabel: 'Raise to 3bb', closeThresholdBb: 0.05 };
  const detail = (hand: string) =>
    textOf(
      renderToStaticMarkup(
        createElement(HandDetail, { hand, frequencies: BTN_3.hands[hand], spot, titleId: 't' }),
      ),
    );

  it('says a close hand is close and shows what folding is worth against raising', () => {
    const text = detail('65s');
    expect(text).toContain('Close decision: raising and folding are within 0.05 big blinds of each other. Either choice is fine.');
    expect(text).toContain('Folding is worth 0.047 big blinds more than raising each time you are dealt this hand with everyone folding to you.');
  });

  it('gives a close hand no hand-type reason, only that it is close and which way it went', () => {
    const text = detail('65s');
    const side = BTN_3.hands['65s'].raise >= 50 ? 'raises' : 'folds';
    expect(text).toContain(`The chart ${side} this hand, but only just. Raising and folding are worth almost the same here, so there is no poker lesson in which way it went.`);
    expect(detail('AA')).not.toContain('only just');
  });

  it('shows the gap for a clear hand without the close line', () => {
    const text = detail('AA');
    expect(text).toContain('Raising is worth 7.72 big blinds more than folding');
    expect(text).not.toContain('Close decision');
  });

  it('shows neither on a chart with no values', () => {
    const plain = { raise: 0, call: 0, fold: 100 };
    const text = textOf(
      renderToStaticMarkup(createElement(HandDetail, { hand: '72o', frequencies: plain, spot, titleId: 't' })),
    );
    expect(text).not.toContain('Close decision');
    expect(text).not.toContain('is worth');
  });
});

describe('describeEvGap', () => {
  it('formats small gaps to three places and large ones to two', () => {
    expect(formatBigBlinds(-0.047)).toBe('0.047');
    expect(formatBigBlinds(7.7249)).toBe('7.72');
  });

  it('says which action is worth more, or that they are level, or nothing without a value', () => {
    expect(describeEvGap(0.2)).toMatch(/^Raising is worth 0\.200 big blinds more than folding/);
    expect(describeEvGap(-0.2)).toMatch(/^Folding is worth 0\.200 big blinds more than raising/);
    expect(describeEvGap(0.0004)).toMatch(/^Raising and folding are worth the same/);
    expect(describeEvGap(null)).toBeNull();
    expect(describeEvGap(undefined)).toBeNull();
  });
});

describe('the placeholder notice', () => {
  it('names a placeholder chart set by its table size', () => {
    const text = textOf(renderToStaticMarkup(createElement(PlaceholderBanner, { dataset: asPlaceholder(nine) })));
    expect(text).toContain('Placeholder charts. The nine-player charts are not solved yet');
    expect(text).toContain('Do not study from them.');
  });

  it('shows nothing for the solved six-player and nine-player charts, or before a chart has loaded', () => {
    expect(renderToStaticMarkup(createElement(PlaceholderBanner, { dataset: six }))).toBe('');
    expect(renderToStaticMarkup(createElement(PlaceholderBanner, { dataset: nine }))).toBe('');
    expect(renderToStaticMarkup(createElement(PlaceholderBanner, { dataset: null }))).toBe('');
  });
});
