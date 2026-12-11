import { describe, expect, it } from 'vitest';
import {
  reportForAnySituation,
  reportForExplore,
  reportForOpening,
  reportForRaise,
} from '../src/lib/chart-report';

const URL = 'https://gtolibre.app/#/learn';

describe('reportForOpening', () => {
  it('names the mode, table, raise size, seat, hand and link', () => {
    const text = reportForOpening({ format: '6max', openSizeBb: 2.5, seatPhrase: 'the cutoff', hand: 'AKs', url: URL });
    expect(text.split('\n')).toEqual([
      'Chart: First to act, six players, 2.5bb.',
      'Spot: Raise first from the cutoff.',
      'Hand: AKs',
      'What looks wrong: (fill in)',
      `Link: ${URL}`,
    ]);
  });

  it('leaves the hand to fill in when none is picked', () => {
    const text = reportForOpening({ format: '9max', openSizeBb: 2, seatPhrase: 'the button', hand: null, url: URL });
    expect(text).toContain('nine players');
    expect(text).toContain('Hand: (fill in)');
  });
});

describe('reportForRaise', () => {
  it('uses the chart title as the spot', () => {
    const text = reportForRaise({
      format: '6max',
      openSizeBb: 2.5,
      title: 'Big blind facing a raise from the button',
      hand: 'T9s',
      url: URL,
    });
    expect(text).toContain('Chart: Facing a raise, six players, 2.5bb.');
    expect(text).toContain('Spot: Big blind facing a raise from the button.');
    expect(text).toContain('Hand: T9s');
  });
});

describe('reportForAnySituation', () => {
  it('uses the heading and does not double the full stop', () => {
    const text = reportForAnySituation({
      format: '6max',
      openSizeBb: 3,
      heading: 'Cutoff raises, button calls.',
      hand: null,
      url: URL,
    });
    expect(text).toContain('Chart: Any situation, six players, 3bb.');
    expect(text).toContain('Spot: Cutoff raises, button calls.\n');
    expect(text).not.toContain('..');
  });
});

describe('reportForExplore', () => {
  const base = {
    board: 'Q♣ 9♦ 3♥',
    street: 'Flop' as const,
    preflopLine: 'Cutoff raised, big blind called',
    hand: 'AQo',
    url: URL,
  };

  it('includes the board, who raised, the line and the pot', () => {
    const text = reportForExplore({ ...base, moves: ['Big blind checks', 'Cutoff bets 33%'], potBb: 5.5 });
    expect(text).toContain('Chart: Explore.');
    expect(text).toContain('Flop Q♣ 9♦ 3♥.');
    expect(text).toContain('Cutoff raised, big blind called.');
    expect(text).toContain('Line so far: Big blind checks, then Cutoff bets 33%.');
    expect(text).toContain('Pot 5.5 big blinds.');
    expect(text).toContain('Hand: AQo');
  });

  it('says so when no move has been made and leaves out an unknown pot', () => {
    const text = reportForExplore({ ...base, hand: null, moves: [], potBb: null });
    expect(text).toContain('Line so far: no moves yet.');
    expect(text).not.toContain('Pot ');
    expect(text).toContain('Hand: (fill in)');
  });
});
