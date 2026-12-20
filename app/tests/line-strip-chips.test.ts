import type { DecodedNodeAction } from '@schema/postflop.types';
import { describe, expect, it } from 'vitest';
import { groupStrip } from '../src/components/frame/LineStrip';
import { tileWords } from '../src/lib/explore-line';
import { chipText, type StripItem } from '../src/lib/hand-line';

const act = (kind: string, amount: number, potPct: number): DecodedNodeAction => ({ kind, amount, potPct, aggFreqPct: 10, childNodeIdx: 1, label: '' }) as unknown as DecodedNodeAction;

describe('chips of the line strip', () => {
  it('says only what happened: the seat, the action and its size', () => {
    expect(chipText('BB', 'Check')).toBe('BB check');
    expect(chipText('BTN', 'Bet 4.1bb (75%)')).toBe('BTN bet 4.1bb');
    expect(chipText('CO', 'Raise 2.5bb')).toBe('CO raise 2.5bb');
  });

  it('groups the items by street, with the cards each street dealt', () => {
    const step = (id: string): StripItem => ({ kind: 'step', id, seat: 'BB', seatName: 'Big blind', stack: '99bb', choices: [], isNow: false });
    const groups = groupStrip([
      { kind: 'board', id: 'board-0', label: 'Flop', cards: ['Qc', '9d', '3h'] },
      step('back-1'),
      { kind: 'board', id: 'board-2', label: 'Turn', cards: ['As'] },
      step('back-3'),
      { kind: 'slim', id: 'end', text: 'Pick the river card' },
    ]);
    expect(groups.map((g) => [g.label, g.cards.length, g.items.length])).toEqual([
      ['Flop', 3, 1],
      ['Turn', 1, 2],
    ]);
  });

  it('puts a line with no board under Preflop', () => {
    const groups = groupStrip([{ kind: 'slim', id: 'waiting', text: 'BB waits' }]);
    expect(groups.map((g) => g.label)).toEqual(['Preflop']);
  });
});

describe('tile words', () => {
  it('names a bet by its share of the pot and gives the size in big blinds under it', () => {
    expect(tileWords(act('Bet', 18, 33))).toEqual({ name: 'Bet 33%', size: '1.8bb', full: 'Bet 33% (1.8bb)' });
    expect(tileWords(act('Check', 0, 0))).toEqual({ name: 'Check', size: null, full: 'Check' });
    expect(tileWords(act('AllIn', 975, 300)).name).toBe('All-in');
  });
});
