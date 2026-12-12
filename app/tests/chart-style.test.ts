import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  CHART_STYLE_KEY,
  DEFAULT_CHART_STYLE,
  mostPlayedAction,
  mostPlayedOpening,
  parseChartStyle,
} from '../src/lib/chart-style';
import { simplifiedCellName, simplifiedFills } from '../src/lib/vs-raise-view';
import { ChartLegend } from '../src/components/learn/ChartLegend';
import { ChartStyleLine, EvViewToggle } from '../src/components/preflop/EvViewToggle';
import type { VsRaiseAction } from '@schema/vs-raise.types';
import type { VsRaiseCellView } from '../src/lib/vs-raise';

describe('mostPlayedAction', () => {
  it('picks the action with the highest share', () => {
    expect(mostPlayedAction({ fold: 52, call: 32, raise: 16 })).toBe('fold');
    expect(mostPlayedAction({ fold: 10, call: 30, raise: 60 })).toBe('raise');
    expect(mostPlayedAction({ fold: 0, call: 0, raise: 40, allin: 60 })).toBe('allin');
  });

  it('sends a tie to the less aggressive action: fold, then call, then raise, then all-in', () => {
    expect(mostPlayedAction({ fold: 50, raise: 50 })).toBe('fold');
    expect(mostPlayedAction({ call: 50, raise: 50 })).toBe('call');
    expect(mostPlayedAction({ raise: 50, allin: 50 })).toBe('raise');
    expect(mostPlayedAction({ fold: 40, call: 40, raise: 20 })).toBe('fold');
    expect(mostPlayedAction({ call: 34, raise: 33, allin: 33 })).toBe('call');
  });

  it('returns null when no action has a share, as for a hand outside the range', () => {
    expect(mostPlayedAction({})).toBeNull();
    expect(mostPlayedAction({ fold: 0, call: 0, raise: 0 })).toBeNull();
  });

  it('does not let a tiny share beat a bigger one', () => {
    expect(mostPlayedAction({ fold: 0.4, call: 0, raise: 99.6 })).toBe('raise');
  });
});

describe('mostPlayedOpening', () => {
  it('raises when raise is played more than fold and folds on an even split', () => {
    expect(mostPlayedOpening({ raise: 60, call: 0, fold: 40 })).toBe('raise');
    expect(mostPlayedOpening({ raise: 40, call: 0, fold: 60 })).toBe('fold');
    expect(mostPlayedOpening({ raise: 50, call: 0, fold: 50 })).toBe('fold');
  });

  it('folds a hand with no stored share', () => {
    expect(mostPlayedOpening({ raise: 0, call: 0, fold: 0 })).toBe('fold');
  });
});

describe('the stored choice', () => {
  it('is Simplified for a new visitor and for anything unreadable', () => {
    expect(DEFAULT_CHART_STYLE).toBe('simplified');
    expect(parseChartStyle(null)).toBe('simplified');
    expect(parseChartStyle('')).toBe('simplified');
    expect(parseChartStyle('nonsense')).toBe('simplified');
    expect(parseChartStyle('mixed')).toBe('mixed');
    expect(parseChartStyle('simplified')).toBe('simplified');
  });

  it('has a versioned key', () => {
    expect(CHART_STYLE_KEY).toBe('opengto.chartStyle.v1');
  });
});

const chart = { actions: ['fold', 'call', 'raise', 'allin'] as VsRaiseAction[], raiseLabel: 'Three-bet to 7.5bb' };
const cell = (shares: VsRaiseCellView['shares'], over: Partial<VsRaiseCellView> = {}): VsRaiseCellView =>
  ({ hand: 'AKs', inRange: true, shares, isClose: false, gapBb: null, ...over }) as VsRaiseCellView;

describe('simplified fills of a facing-a-raise cell', () => {
  it('is one fill over the whole cell, the most played action', () => {
    const fills = simplifiedFills(chart, cell({ fold: 20, call: 30, raise: 50 }));
    expect(fills).toEqual([{ action: 'raise', pct: 50, widthPct: 100 }]);
  });

  it('breaks a tie toward the less aggressive action', () => {
    expect(simplifiedFills(chart, cell({ fold: 0, call: 50, raise: 50 }))[0].action).toBe('call');
  });

  it('draws nothing for a hand outside the range', () => {
    expect(simplifiedFills(chart, cell(null, { inRange: false }))).toEqual([]);
    expect(simplifiedFills(chart, cell({ fold: 0, call: 0, raise: 0 }))).toEqual([]);
  });

  it('names the single action, with the close mark when there is one', () => {
    expect(simplifiedCellName(chart, cell({ fold: 20, call: 30, raise: 50 }))).toBe('Ace King suited, three-bet');
    expect(simplifiedCellName(chart, cell({ fold: 20, call: 60, raise: 20 }, { isClose: true }))).toBe(
      'Ace King suited, call, close decision',
    );
  });
});

describe('the switch and the legend', () => {
  const noop = () => undefined;
  it('shows both options and the one line in Simplified', () => {
    const html = renderToStaticMarkup(
      createElement(EvViewToggle, { view: 'strategy', onChange: noop, available: true, chartStyle: 'simplified', onChartStyle: noop }),
    );
    expect(html).toContain('>Simplified<');
    expect(html).toContain('>Mixed<');
    const line = renderToStaticMarkup(createElement(ChartStyleLine, { chartStyle: 'simplified', view: 'strategy' }));
    expect(line).toContain('Each hand shows its most played action. Switch to Mixed for the exact split.');
  });

  it('drops the line in Mixed and disables the switch in the EV view', () => {
    const mixed = renderToStaticMarkup(
      createElement(EvViewToggle, { view: 'strategy', onChange: noop, available: true, chartStyle: 'mixed', onChartStyle: noop }),
    );
    const mixedLine = renderToStaticMarkup(createElement(ChartStyleLine, { chartStyle: 'mixed', view: 'strategy' }));
    expect(mixedLine).not.toContain('Each hand shows its most played action');
    expect(mixedLine).toContain('pf-head-line');
    expect(mixed).toContain('name="chart-style"');
    const ev = renderToStaticMarkup(
      createElement(EvViewToggle, { view: 'ev', onChange: noop, available: true, chartStyle: 'simplified', onChartStyle: noop }),
    );
    const evLine = renderToStaticMarkup(createElement(ChartStyleLine, { chartStyle: 'simplified', view: 'ev' }));
    expect(evLine).not.toContain('Each hand shows its most played action');
    const styleInputs = ev.split('<input').filter((part) => part.includes('name="chart-style"'));
    expect(styleInputs).toHaveLength(2);
    for (const part of styleInputs) expect(part).toContain('disabled');
  });

  it('has a plain Raise and Fold legend in Simplified, with no part-red explanation', () => {
    const simple = renderToStaticMarkup(createElement(ChartLegend, { showExact: false, chartStyle: 'simplified' }));
    expect(simple).toContain('Raise');
    expect(simple).toContain('Fold');
    expect(simple).not.toMatch(/Sometimes|red shows how often|part red/);
    const mixed = renderToStaticMarkup(createElement(ChartLegend, { showExact: false, chartStyle: 'mixed' }));
    expect(mixed).toContain('Sometimes raise');
  });
});
