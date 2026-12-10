import { describe, expect, it } from 'vitest';
import { idleState, rotateFrom, tableModel } from '../../src/components/hands/table-model';
import { layoutFor } from '../../src/lib/hand-builder/layout';

describe('rotateFrom', () => {
  it('puts the chosen seat first and keeps the clockwise order', () => {
    expect(rotateFrom([1, 2, 3, 4, 5, 6], 4)).toEqual([4, 5, 6, 1, 2, 3]);
    expect(rotateFrom([1, 2, 3], 9)).toEqual([1, 2, 3]);
  });
});

describe('the table before the first action', () => {
  it('posts the blinds and leaves everyone else on the full stack', () => {
    const layout = layoutFor(6);
    const state = idleState(6, layout.button, 10000);
    expect(state.stacks[1]).toBe(9950);
    expect(state.stacks[2]).toBe(9900);
    expect(state.stacks[3]).toBe(10000);
    expect(state.bets[1]).toBe(50);
    expect(state.bets[2]).toBe(100);
  });

  it('shows the stacks in the seats, no pot and no card backs until the hand starts', () => {
    const layout = layoutFor(9);
    const model = tableModel({ state: idleState(9, layout.button, 10000), names: layout.names, hero: layout.button, started: false, heroCards: [null, null] });
    expect(model.n).toBe(9);
    expect(model.pot).toBeNull();
    expect(Object.values(model.seats).filter((seat) => seat.backs)).toHaveLength(0);
    expect(model.seats[layout.button].hero).toBe(true);
    expect(model.seats[1].stack).toBe('99.5');
    expect(model.seats[1].putText).toBe('0.5');
  });

  it('draws the hero at the bottom: the order starts at the hero seat', () => {
    const layout = layoutFor(6);
    const model = tableModel({ state: idleState(6, layout.button, 10000), names: layout.names, hero: 3, started: true, heroCards: ['Ah', 'Kd'] });
    expect(model.order[0]).toBe(3);
    expect(model.order).toHaveLength(6);
    expect(model.seats[4].backs).toBe(true);
    expect(model.seats[3].backs).toBe(false);
  });
});
