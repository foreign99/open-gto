import type { DecodedChunkNode, DecodedDecisionNode, DecodedNodeAction } from '@schema/postflop.types';
import { describe, expect, it } from 'vitest';
import { actionText, chartTitle, choicesOf, exploreStrip, isAllInCall, postflopFacts, tenthsToBb } from '../src/lib/explore-line';

const act = (kind: string, amount: number, potPct: number, aggFreqPct: number, childNodeIdx = 1): DecodedNodeAction =>
  ({ kind, amount, potPct, aggFreqPct, childNodeIdx, label: '' }) as unknown as DecodedNodeAction;

const node = {
  type: 'decision',
  actingPlayer: 'oop',
  pot: 55,
  remainingStack: 975,
  actions: [act('Check', 0, 0, 60), act('Bet', 18, 33, 38), act('Bet', 41, 75, 2)],
} as unknown as DecodedDecisionNode;

describe('explore line', () => {
  it('says amounts in big blinds', () => {
    expect(tenthsToBb(975)).toBe('97.5bb');
    expect(tenthsToBb(18)).toBe('1.8bb');
  });

  it('words an action with its size and share of the pot, and a call with no amount plainly', () => {
    expect(actionText(act('Check', 0, 0, 1))).toBe('Check');
    expect(actionText(act('Bet', 18, 33, 1))).toBe('Bet 1.8bb (33%)');
    expect(actionText(act('Call', 0, 0, 1))).toBe('Call');
    expect(actionText(act('Call', 18, 0, 1))).toBe('Call 1.8bb');
  });

  it('leaves off an action used under 3 percent, unless it was the one taken', () => {
    expect(choicesOf(node, null).map((c) => c.label)).toEqual(['Check', 'Bet 1.8bb (33%)']);
    expect(choicesOf(node, 2).map((c) => c.label)).toEqual(['Check', 'Bet 1.8bb (33%)', 'Bet 4.1bb (75%)']);
    expect(choicesOf(node, 1).find((c) => c.taken)?.id).toBe('act-1');
  });

  it('draws the board, the moves and the seat to act as strip items', () => {
    const items = exploreStrip(
      [
        { label: 'Flop', street: 'flop', nodeIdx: 0, cards: [1, 2, 3] },
        { label: 'BB checks', street: 'flop', nodeIdx: 1, seat: 'BB', stack: '97.5bb' },
      ],
      { seat: 'BTN', stack: '97.5bb', node },
      null,
    );
    expect(items.map((i) => i.id)).toEqual(['board-0', 'back-1', 'now']);
    expect(items[2]).toMatchObject({ kind: 'step', isNow: true, seat: 'BTN' });
  });

  it('ends the strip with a slim card when the hand goes on or is over', () => {
    expect(exploreStrip([], null, 'turn').at(-1)).toMatchObject({ kind: 'slim', id: 'end' });
  });

  it('titles the chart by street and seat, or by what is picked', () => {
    expect(chartTitle('flop', 'BTN', null)).toMatch(/^Flop, .* to act$/);
    expect(chartTitle('flop', null, 'turn')).toBe('Flop, pick the turn card');
    expect(chartTitle('turn', null, 'over')).toBe('Turn, the hand ends here');
  });

  it('works out the pot, what is behind, what is to call and the pot odds', () => {
    const facing = { ...node, actions: [act('Fold', 0, 0, 20), act('Call', 18, 0, 50), act('Raise', 54, 100, 30)] } as DecodedDecisionNode;
    expect(postflopFacts(facing)).toEqual({ pot: '5.5bb', behind: '97.5bb', toCall: '1.8bb', odds: '25%' });
    expect(postflopFacts(node).odds).toBe('none');
  });
});

describe('a turn that ends all in', () => {
  // The big blind goes all in; the button calls (node 1) or folds (node 2). Node 3 is a street end with chips behind.
  const end = (type: string, remainingStack: number) => ({ type, pot: 900, remainingStack, reachFreqPct: 0 }) as unknown as DecodedChunkNode;
  const allIn = { ...node, actingPlayer: 'ip', actions: [act('Call', 400, 0, 50, 1), act('Fold', 0, 0, 50, 2)] } as unknown as DecodedChunkNode;
  const nodes = [allIn, end('terminal', 0), end('terminal', 0), end('turn-leaf', 120), end('turn-leaf', 0)];

  it('is a call with nothing behind, not a fold to the all in', () => {
    expect(isAllInCall(nodes, 1)).toBe(true);
    expect(isAllInCall(nodes, 2)).toBe(false);
  });

  it('is a street end only when no chips are left', () => {
    expect(isAllInCall(nodes, 3)).toBe(false);
    expect(isAllInCall(nodes, 4)).toBe(true);
    expect(isAllInCall(nodes, 0)).toBe(false);
  });
});
