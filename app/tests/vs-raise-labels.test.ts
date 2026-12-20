import type { VsRaiseDataset } from '@schema/vs-raise.types';
import { describe, expect, it } from 'vitest';
import data from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import {
  actionLabel,
  actionLabelInWords,
  describeShares,
  formatShare,
  MARKED_REVIEW_NOTE,
  SITUATION_LABEL,
  vsRaiseCloseText,
  vsRaiseDescription,
  vsRaisePrompt,
  vsRaiseTitle,
} from '../src/lib/vs-raise-labels';
import { vsRaiseLegend } from '../src/lib/vs-raise';
import { SITUATION_CHOICE_LABEL } from '../src/lib/vs-raise-view';

const dataset = data as unknown as VsRaiseDataset;
const chart = (id: string) => dataset.charts.find((c) => c.id === `cash-100bb-6max-${id}-2.5`)!;

describe('chart titles and descriptions', () => {
  it('name the spot facing an open', () => {
    const c = chart('BTN-vs-CO-facing-open');
    expect(vsRaiseTitle(c)).toBe('Button facing a raise from the cutoff');
    expect(vsRaiseDescription(c)).toBe('Cutoff raised to 2.5 big blinds and it is your turn on the button.');
  });

  it('name the spot facing a three-bet', () => {
    const c = chart('CO-vs-BTN-facing-3bet');
    expect(vsRaiseTitle(c)).toBe('Cutoff facing a re-raise from the button');
    expect(vsRaiseDescription(c)).toBe('Cutoff raised to 2.5 big blinds and the button re-raised to 7.5 big blinds.');
  });

  it('use the small blind open size of 3 and under the gun without "the"', () => {
    expect(vsRaiseDescription(chart('SB-vs-BB-facing-3bet'))).toBe(
      'Small blind raised to 3 big blinds and the big blind re-raised to 9 big blinds.',
    );
    expect(vsRaiseTitle(chart('UTG-vs-HJ-facing-3bet'))).toBe('Under the gun facing a re-raise from the hijack');
  });

  it('name the spot facing the all-in', () => {
    const c = chart('BTN-vs-CO-facing-4bet-allin');
    expect(vsRaiseTitle(c)).toBe('Button facing an all-in from the cutoff');
    expect(vsRaiseDescription(c)).toBe(
      'Cutoff raised to 2.5 big blinds, the button re-raised to 7.5 big blinds and the cutoff went all-in for 100 big blinds.',
    );
  });
});

describe('titles and descriptions of the four-bet kinds', () => {
  it('name the spot facing the sized four-bet', () => {
    const c = chart('BB-vs-SB-facing-4bet');
    expect(vsRaiseTitle(c)).toBe('Big blind facing a four-bet from the small blind');
    expect(vsRaiseDescription(c)).toBe(
      'Small blind raised to 3 big blinds, the big blind re-raised to 9 big blinds and the small blind four-bet to 22.5 big blinds.',
    );
  });

  it('name the spot of the opener facing the all-in after the four-bet', () => {
    const c = chart('SB-vs-BB-facing-5bet-allin');
    expect(vsRaiseTitle(c)).toBe('Small blind facing an all-in from the big blind');
    expect(vsRaiseDescription(c)).toBe(
      'Small blind raised to 3 big blinds, the big blind re-raised to 9 big blinds, the small blind four-bet to 22.5 big blinds and the big blind went all-in for 100 big blinds.',
    );
  });

  it('give each kind its own short name', () => {
    expect(SITUATION_LABEL['facing-4bet']).toBe('Facing a four-bet');
    expect(SITUATION_LABEL['facing-5bet-allin']).toBe('Facing an all-in after a four-bet');
    expect(new Set(Object.values(SITUATION_LABEL)).size).toBe(5);
    expect(new Set(Object.values(SITUATION_CHOICE_LABEL)).size).toBe(5);
  });
});

describe('practice questions', () => {
  it('ask facing an open and facing a three-bet', () => {
    expect(vsRaisePrompt(chart('BTN-vs-CO-facing-open'))).toBe(
      'You are on the button. The cutoff raised to 2.5 big blinds. What do you do?',
    );
    expect(vsRaisePrompt(chart('UTG-vs-BTN-facing-3bet'))).toBe(
      'You raised to 2.5 big blinds from under the gun. The button re-raised to 7.5 big blinds. What do you do?',
    );
    expect(vsRaisePrompt(chart('BB-vs-UTG-facing-open'))).toBe(
      'You are in the big blind. Under the gun raised to 2.5 big blinds. What do you do?',
    );
  });
});

describe('practice questions of the four-bet kinds', () => {
  it('ask the three-bettor and the opener in the order the betting went', () => {
    expect(vsRaisePrompt(chart('BB-vs-HJ-facing-4bet'))).toBe(
      'You re-raised to 10 big blinds from the big blind. The hijack four-bet to 25 big blinds. What do you do?',
    );
    expect(vsRaisePrompt(chart('HJ-vs-BB-facing-5bet-allin'))).toBe(
      'You raised to 2.5 big blinds from the hijack, the big blind re-raised to 10 big blinds and you four-bet to 25 big blinds. The big blind went all-in for 100 big blinds. What do you do?',
    );
  });
});

describe('action names', () => {
  it('come from the chart on the two new kinds too', () => {
    const four = chart('BB-vs-SB-facing-4bet');
    expect(four.actions.map((a) => actionLabel(four, a))).toEqual(['Fold', 'Call 22.5bb', 'All-in 100bb']);
    const five = chart('SB-vs-BB-facing-5bet-allin');
    expect(five.actions.map((a) => actionLabel(five, a))).toEqual(['Fold', 'Call 100bb']);
  });

  it('come from the chart and keep the all-in as an all-in', () => {
    const c = chart('UTG-vs-HJ-facing-3bet');
    expect(c.actions.map((a) => actionLabel(c, a))).toEqual(['Fold', 'Call 7.5bb', 'Four-bet to 18.75bb', 'All-in 100bb']);
    expect(actionLabelInWords(c, 'allin')).toBe('All-in 100 big blinds');
  });

  it('describe the solve shares in a sentence, leaving out actions at 0%', () => {
    const c = chart('BTN-vs-CO-facing-open');
    expect(describeShares(c, { fold: 0, call: 60, raise: 40, allin: 0 })).toBe(
      'The solve calls 60% and three-bets 40% of the time with this hand.',
    );
    expect(describeShares(chart('UTG-vs-HJ-facing-3bet'), { fold: 45, call: 43, raise: 0, allin: 12 })).toBe(
      'The solve folds 45%, calls 43% and goes all-in 12% of the time with this hand.',
    );
    expect(describeShares(chart('BB-vs-SB-facing-4bet'), { fold: 56, call: 11.3, allin: 32.7 })).toBe(
      'The solve folds 56%, calls 11% and goes all-in 33% of the time with this hand.',
    );
    expect(formatShare(0.4)).toBe('under 1%');
  });
});

describe('copy rule', () => {
  const BANNED = /[–—]|--|\b(simply|seamless|unlock|leverage|robust|delve)\b/i;

  it('holds for every title, description, question, situation name and legend line', () => {
    const texts = dataset.charts.flatMap((c) => [
      vsRaiseTitle(c),
      vsRaiseDescription(c),
      vsRaisePrompt(c),
      ...vsRaiseLegend(c).flatMap((entry) => [entry.label, entry.detail ?? '']),
    ]);
    texts.push(...Object.values(SITUATION_LABEL), ...Object.values(SITUATION_CHOICE_LABEL), MARKED_REVIEW_NOTE, vsRaiseCloseText());
    for (const text of texts) expect(text, text).not.toMatch(BANNED);
  });
});

describe('the out-of-range wording', () => {
  it('describes the striped cell the chart draws, not a gray one', async () => {
    const { NOT_IN_RANGE_DETAIL } = await import('../src/lib/vs-raise-labels');
    expect(NOT_IN_RANGE_DETAIL).not.toMatch(/gray|gray/i);
    expect(NOT_IN_RANGE_DETAIL).toMatch(/striped/);
  });

  it('the chart notes do not call those cells gray either', async () => {
    const status = (await import('../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json')).default as { noteTexts: Record<string, string> };
    for (const text of Object.values(status.noteTexts)) expect(text).not.toMatch(/\bgr[ae]y\b/i);
  });
});
