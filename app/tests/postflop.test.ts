import type {
  DecodedChunkNode,
  DecodedDecisionNode,
  DecodedNodeAction,
  PostflopActionKind,
} from '@schema/postflop.types';
import { describe, expect, it } from 'vitest';
import {
  buildPlainEnglishPostflopSummary,
  describeActionLabel,
  describeCellStrategy,
  describeHandKey,
  describePotFraction,
  describeSpotTitle,
  findFirstMixedDecision,
  formatFlopString,
  seatSubject,
} from '../src/lib/postflop';

function action(kind: PostflopActionKind, potPct: number, aggFreqPct: number, child = 1): DecodedNodeAction {
  return { kind, amount: 0, potPct, aggFreqPct, childNodeIdx: child, label: `${kind} ${potPct}%` };
}

function decision(actions: DecodedNodeAction[], player: 'oop' | 'ip' = 'oop'): DecodedDecisionNode {
  return {
    type: 'decision',
    actingPlayer: player,
    pot: 55,
    remainingStack: 975,
    reachFreqPct: 100,
    actions,
    strategies: new Uint8Array(0),
    actingWeights: new Uint8Array(0),
  };
}

const BANNED = /[–—]|--|unlock|seamless|dive in|elevate|empower|game-changer/i;

describe('buildPlainEnglishPostflopSummary', () => {
  const button = seatSubject('BTN');

  it('describes a mix of checks and bets in words', () => {
    const text = buildPlainEnglishPostflopSummary(
      decision([action('Check', 0, 54), action('Bet', 33, 40), action('Bet', 75, 6)], 'ip'),
      button,
    );
    expect(text).toBe(
      'The button checks 54% of the time and bets 46%, mostly small bets, most often a third of the pot.',
    );
  });

  it('describes a player who checks nearly everything', () => {
    const text = buildPlainEnglishPostflopSummary(
      decision([action('Check', 0, 96), action('Bet', 33, 4)]),
      seatSubject('BB'),
    );
    expect(text).toBe('The big blind checks nearly every hand (96%).');
  });

  it('describes a player who bets most hands', () => {
    const text = buildPlainEnglishPostflopSummary(
      decision([action('Check', 0, 20), action('Bet', 100, 80)]),
      button,
    );
    expect(text).toBe('The button bets most hands (80%), mostly big bets, most often the pot.');
  });

  it('describes facing a bet: mostly folding', () => {
    const text = buildPlainEnglishPostflopSummary(
      decision([action('Fold', 0, 70), action('Call', 0, 25), action('Raise', 60, 5)]),
      seatSubject('BB'),
    );
    expect(text).toBe('The big blind folds most hands (70%) and keeps only 30% to play on.');
  });

  it('describes facing a bet: calling and raising', () => {
    const text = buildPlainEnglishPostflopSummary(
      decision([action('Fold', 0, 30), action('Call', 0, 45), action('Raise', 60, 25)]),
      seatSubject('BB'),
    );
    expect(text).toBe('The big blind keeps 70% of hands, calling with 45% and raising with 25%.');
  });

  it('describes facing a bet: mostly calling', () => {
    const text = buildPlainEnglishPostflopSummary(
      decision([action('Fold', 0, 20), action('Call', 0, 74), action('Raise', 60, 6)]),
      seatSubject('BB'),
    );
    expect(text).toBe('The big blind mostly calls (74%) and rarely raises (6%).');
  });

  it('handles a node with no actions', () => {
    expect(buildPlainEnglishPostflopSummary(decision([]), button)).toBe(
      'The button has no choices here.',
    );
  });

  it('never uses dashes, double hyphens, positions jargon or stock phrases', () => {
    const samples = [
      decision([action('Check', 0, 54), action('Bet', 33, 40), action('Bet', 125, 6)]),
      decision([action('Check', 0, 96), action('Bet', 33, 4)]),
      decision([action('Fold', 0, 70), action('Call', 0, 30)]),
      decision([action('Check', 0, 10), action('Bet', 125, 60), action('AllIn', 0, 30)]),
    ];
    for (const node of samples) {
      const text = buildPlainEnglishPostflopSummary(node, button);
      expect(text).not.toMatch(BANNED);
      expect(text).not.toMatch(/\b(IP|OOP|SRP|3BP|BTN|BB)\b/);
    }
  });
});

describe('findFirstMixedDecision', () => {
  const terminal: DecodedChunkNode = { type: 'terminal', pot: 55, remainingStack: 975, reachFreqPct: 1 };

  it('stays on the root when it already has a real choice', () => {
    const nodes: DecodedChunkNode[] = [decision([action('Check', 0, 60), action('Bet', 33, 40)]), terminal];
    expect(findFirstMixedDecision(nodes)).toEqual({ nodeIdx: 0, path: [] });
  });

  it('follows a forced step to the next decision with several options', () => {
    const nodes: DecodedChunkNode[] = [
      decision([action('Check', 0, 100, 1), action('Bet', 33, 0, 2)]),
      decision([action('Check', 0, 54, 2), action('Bet', 33, 46, 2)], 'ip'),
      terminal,
    ];
    expect(findFirstMixedDecision(nodes)).toEqual({
      nodeIdx: 1,
      path: [{ fromNodeIdx: 0, actionIdx: 0 }],
    });
  });

  it('treats an action under 5% as not a real choice', () => {
    const nodes: DecodedChunkNode[] = [
      decision([action('Check', 0, 97, 1), action('Bet', 33, 3, 2)]),
      decision([action('Check', 0, 50, 2), action('Bet', 33, 50, 2)], 'ip'),
      terminal,
    ];
    expect(findFirstMixedDecision(nodes).nodeIdx).toBe(1);
  });

  it('falls back to the root when no decision has a real choice', () => {
    const nodes: DecodedChunkNode[] = [
      decision([action('Check', 0, 100, 1), action('Bet', 33, 0, 2)]),
      terminal,
    ];
    expect(findFirstMixedDecision(nodes)).toEqual({ nodeIdx: 0, path: [] });
  });
});

describe('plain-language helpers', () => {
  it('turns bet sizes into words', () => {
    expect(describePotFraction(33)).toBe('a third of the pot');
    expect(describePotFraction(66)).toBe('two thirds of the pot');
    expect(describePotFraction(50)).toBe('half the pot');
    expect(describePotFraction(125)).toBe('125% of the pot');
    expect(describeActionLabel(action('Bet', 33, 10))).toBe('Bet a third of the pot');
    expect(describeActionLabel(action('Check', 0, 10))).toBe('Check');
  });

  it('names hands in words', () => {
    expect(describeHandKey('AKs')).toBe('Ace King suited');
    expect(describeHandKey('T9o')).toBe('Ten Nine offsuit');
    expect(describeHandKey('66')).toBe('Pair of sixes');
    expect(describeHandKey('AA')).toBe('Pair of aces');
  });

  it('describes a grid cell for a screen reader', () => {
    const actions = [action('Check', 0, 50), action('Bet', 33, 50)];
    expect(describeCellStrategy('AKs', [40, 60], actions)).toBe(
      'Ace King suited: bets a third of the pot 60% of the time, checks 40%',
    );
  });

  it('writes spot titles without position shorthand', () => {
    const srp = { potType: 'SRP', ipSeat: 'BTN', oopSeat: 'BB' };
    expect(describeSpotTitle(srp, 'As7d2c')).toBe('Button raised, big blind called. Flop: A♠ 7♦ 2♣');
    expect(formatFlopString('KsQd8c')).toBe('K♠ Q♦ 8♣');
    const threeBet = { potType: '3BP', ipSeat: 'BTN', oopSeat: 'BB' };
    expect(describeSpotTitle(threeBet, 'KsQd8c')).not.toMatch(/\b(3BP|BTN|BB|IP|OOP)\b/);
  });
});
