import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  clearFoldHands,
  clearRaiseHands,
  closeHands,
  mixedHands,
  raisePercent,
} from '@schema/chart-hands';
import { ALL_CANONICAL_HANDS, type PreflopDataset } from '@schema/preflop.types';
import {
  HAND_KINDS,
  QUESTION_KINDS,
  READY_QUESTION_KINDS,
  READY_STEP_KINDS,
  SEAT_RULES,
  STEP_KINDS,
  TABLE_SHOWS,
  TRUTH_CLASSES,
} from '@schema/lesson.types';
import {
  chartIssues,
  checkBasicsFiles,
  listKeyAnswers,
  QUESTION_FIELDS,
  STEP_FIELDS,
  validateBasicsIndex,
  validateLesson,
  type ValidationIssue,
} from '@schema/validate-lesson';

import { raiseFrequency } from '../src/lib/charts';
import realSixSeat from '../src/data/preflop/cash-6max-100bb.json';

const REAL_SIX = realSixSeat as unknown as PreflopDataset;
const ALL_HANDS: readonly string[] = ALL_CANONICAL_HANDS;
const FIXTURE_TEXT = readFileSync(resolve(__dirname, 'fixtures/basics/fixture-lesson.json'), 'utf8');
const BASICS_DIR = resolve(__dirname, '../src/content/basics');
const SCRIPT = resolve(__dirname, '../scripts/validate-content.mjs');

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function fixture(): Json {
  return JSON.parse(FIXTURE_TEXT) as Json;
}

function problems(lesson: unknown): ValidationIssue[] {
  return validateLesson(lesson).errors;
}

/** The one problem a change causes, as "path: message". */
function only(change: (lesson: Json) => void): string {
  const lesson = fixture();
  change(lesson);
  const found = problems(lesson);
  expect(found, JSON.stringify(found)).toHaveLength(1);
  return `${found[0].path}: ${found[0].message}`;
}

describe('the fixture lesson', () => {
  it('is valid and covers every release 1 step and question kind', () => {
    expect(problems(fixture())).toEqual([]);
    const lesson = fixture();
    expect(new Set(lesson.steps.map((s: Json) => s.kind))).toEqual(new Set(STEP_KINDS));
    expect(new Set(lesson.questions.pool.map((q: Json) => q.kind))).toEqual(new Set(QUESTION_KINDS));
  });

  it('does not use copy the app rules forbid', () => {
    expect(FIXTURE_TEXT).not.toMatch(/—|–|\s-\s|--/);
  });
});

describe('lesson fields', () => {
  it('refuses anything that is not an object', () => {
    for (const value of [null, undefined, 'seats', 7, [], [fixture()], true]) {
      expect(problems(value)).toHaveLength(1);
      expect(problems(value)[0].path).toBe('lesson');
    }
  });

  it('names a missing field', () => {
    for (const key of ['id', 'title', 'idea', 'minutes', 'truth', 'needs', 'steps', 'questions']) {
      const lesson = fixture();
      delete lesson[key];
      const found = problems(lesson);
      expect(found.map((f) => f.path), key).toContain(key);
    }
  });

  it('catches a misspelt field instead of ignoring it', () => {
    expect(only((l) => (l.titel = 'x'))).toMatch(/^titel: unknown field.*title/);
  });

  it('checks the id', () => {
    for (const id of ['Seats', 'two words', '../x', '-a', 'a--b', '', 'a'.repeat(41), '__proto__', 7, null]) {
      expect(only((l) => (l.id = id)), String(id)).toMatch(/^id: must be lower case words joined by hyphens/);
    }
  });

  it('checks minutes and truth', () => {
    for (const minutes of [0, -1, 2.5, 31, '3', null]) {
      expect(only((l) => (l.minutes = minutes))).toMatch(/^minutes: must be a whole number from 1 to 30/);
    }
    for (const truth of ['maybe', 'Rules', '', 3]) {
      expect(only((l) => (l.truth = truth))).toMatch(/^truth: must be one of/);
    }
    for (const truth of TRUTH_CLASSES) {
      const lesson = fixture();
      lesson.truth = truth;
      expect(problems(lesson)).toEqual([]);
    }
  });

  it('checks title and idea length and emptiness', () => {
    expect(only((l) => (l.title = '   '))).toMatch(/^title: must be a non-empty/);
    expect(only((l) => (l.title = 'x'.repeat(81)))).toMatch(/^title: is 81 characters long; the limit is 80/);
    expect(only((l) => (l.idea = 'x'.repeat(201)))).toMatch(/^idea: is 201/);
    expect(only((l) => (l.idea = 5))).toMatch(/^idea: must be a non-empty/);
  });

  it('checks needs', () => {
    expect(only((l) => (l.needs = ['fixture-lesson']))).toMatch(/^needs\[1\]: a lesson cannot need itself/);
    expect(only((l) => (l.needs = ['a', 'a']))).toMatch(/^needs: lists the same lesson twice/);
    expect(only((l) => (l.needs = ['Not An Id']))).toMatch(/^needs\[1\]: must be lower case/);
    expect(only((l) => (l.needs = 'seats'))).toMatch(/^needs: must be a list/);
  });
});

describe('copy rules in lesson text', () => {
  it('refuses dashes used as punctuation in any text', () => {
    const cases: [string, RegExp][] = [
      ['Fold — always', /em dash/],
      ['5–25% of hands', /en dash/],
      ['one - two', /spaced hyphen/],
      ['one -- two', /double hyphen/],
    ];
    for (const [text, name] of cases) {
      expect(only((l) => (l.steps[1].text = text))).toMatch(name);
      expect(only((l) => (l.questions.pool[0].why = text))).toMatch(name);
      expect(only((l) => (l.steps[3].options[0] = text))).toMatch(name);
    }
  });

  it('leaves hyphens inside words alone', () => {
    const lesson = fixture();
    lesson.steps[1].text = 'A six-player table, a re-raise and a 3-bet.';
    expect(problems(lesson)).toEqual([]);
  });
});

describe('steps', () => {
  it('needs four to six steps', () => {
    expect(only((l) => (l.steps = l.steps.slice(0, 3)))).toMatch(/^steps: needs 4 to 6 steps \(has 3\)/);
    expect(only((l) => (l.steps = [...l.steps, l.steps[0]])).startsWith('steps:')).toBe(true);
    expect(only((l) => (l.steps = 'none'))).toMatch(/^steps: must be a list/);
  });

  it('names the step and its heading in every problem', () => {
    const lesson = fixture();
    lesson.steps[1].answer = { seat: 'XX' };
    const [issue] = problems(lesson);
    expect(issue.path).toBe('step 2 "The button" > answer.seat');
    expect(issue.message).toMatch(/must be a seat name/);
    expect(issue.message).toContain('"XX"');
  });

  it('refuses a step that is not an object or has no known kind', () => {
    expect(only((l) => (l.steps[0] = 'text'))).toMatch(/^step 1: must be an object/);
    expect(only((l) => (l.steps[0].kind = 'slider-calc'))).toMatch(/step 1 "The idea" > kind: must be one of .* Other kinds arrive in release 2/);
    expect(only((l) => delete l.steps[0].kind)).toMatch(/> kind: must be one of/);
  });

  it('refuses an unknown or kind-wrong field', () => {
    expect(only((l) => (l.steps[0].ask = 'Tap'))).toMatch(/step 1 "The idea" > ask: unknown field/);
    expect(only((l) => (l.steps[2].onRight = 'Yes'))).toMatch(/> onRight: unknown field/);
    expect(only((l) => (l.steps[1].extra = 1))).toMatch(/> extra: unknown field/);
  });

  it('lets a text step link to a known section of the app, and nothing else', () => {
    const lesson = fixture();
    lesson.steps[0].link = 'about-charts';
    expect(problems(lesson)).toEqual([]);
    expect(only((l) => (l.steps[0].link = 'https://example.com'))).toMatch(/step 1 "The idea" > link: must be one of "about-charts"/);
    const other = fixture().steps.findIndex((step: Json) => step.kind !== 'text');
    expect(only((l) => (l.steps[other].link = 'about-charts'))).toMatch(/> link: unknown field/);
  });

  it('needs the text an interactive step shows', () => {
    expect(only((l) => delete l.steps[1].ask)).toMatch(/step 2 "The button" > ask: must be a non-empty/);
    expect(only((l) => delete l.steps[1].onRight)).toMatch(/> onRight: must be a non-empty/);
    expect(only((l) => delete l.steps[0].heading)).toMatch(/^step 1 > heading: must be a non-empty/);
    expect(only((l) => (l.steps[0].text = 'x'.repeat(701)))).toMatch(/> text: is 701 characters long/);
  });
});

describe('tables', () => {
  it('needs a table on a tap and an order step, and checks it', () => {
    expect(only((l) => delete l.steps[1].table)).toMatch(/step 2 "The button" > table: must be an object/);
    expect(only((l) => (l.steps[1].table.format = '7max'))).toMatch(/> table.format: must be one of/);
    expect(only((l) => (l.steps[1].table.show = ['dealer', 'dealer']))).toMatch(/> table.show: lists the same entry twice/);
    expect(only((l) => (l.steps[1].table.show = ['dealer', 'sparkles']))).toMatch(/> table.show: each entry must be/);
    expect(only((l) => (l.steps[1].table.show = []))).toMatch(/> table.show: must be a non-empty list/);
    expect(only((l) => (l.steps[1].table.colour = 'red'))).toMatch(/> table.colour: unknown field/);
  });

  it('knows what a table can show, and no longer knows "names" or "board" as shows', () => {
    expect([...TABLE_SHOWS]).toEqual(['dealer', 'blinds', 'shares', 'legend']);
    for (const show of TABLE_SHOWS) {
      const lesson = fixture();
      lesson.steps[1].table.show = [...new Set(['dealer', show])];
      expect(problems(lesson)).toEqual([]);
    }
    for (const old of ['names', 'board']) {
      expect(only((l) => (l.steps[1].table.show = ['dealer', old]))).toMatch(/> table.show: each entry must be/);
    }
  });

  it('accepts inHand seats and refuses a bad one', () => {
    const good = fixture();
    good.questions.pool[1].table.inHand = ['BTN', 'SB', 'BB'];
    expect(problems(good)).toEqual([]);
    expect(only((l) => (l.questions.pool[1].table.inHand = ['BTN', 'BTN']))).toMatch(/inHand: lists the same seat twice/);
    expect(only((l) => (l.questions.pool[1].table.inHand = ['Dealer']))).toMatch(/inHand: must be a seat name/);
    expect(only((l) => (l.questions.pool[1].table.inHand = []))).toMatch(/inHand: must be a non-empty list/);
  });
});

describe('seat answers', () => {
  it('needs a seat or a rule', () => {
    expect(only((l) => (l.steps[1].answer = {}))).toMatch(/> answer: needs either "seat" or "rule"/);
    expect(only((l) => delete l.steps[1].answer)).toMatch(/> answer: must be an object/);
    expect(only((l) => (l.steps[1].answer = { seat: 'BTN', rule: 'nextButton' }))).toMatch(/answer.rule: unknown field/);
  });

  it('knows the rules and what each needs', () => {
    for (const rule of SEAT_RULES) expect(rule).toBeTruthy();
    expect(only((l) => (l.questions.pool[0].answer = { rule: 'whoever' }))).toMatch(/answer.rule: must be one of/);
    expect(only((l) => (l.questions.pool[0].answer = { rule: 'firstToAct' }))).toMatch(/answer.street: must be one of/);
    expect(only((l) => (l.questions.pool[0].answer = { rule: 'lastToAct', street: 'river' }))).toMatch(/answer.street: must be one of/);
    expect(only((l) => (l.questions.pool[0].answer = { rule: 'nextButton' }))).toMatch(/table.show: must include "dealer"/);
    expect(only((l) => (l.questions.pool[1].answer = { rule: 'nextButton', street: 'preflop' }))).toMatch(/answer.street: unknown field/);
  });

  it('keeps nine-seat names out of questions that can be asked at six seats', () => {
    expect(
      only((l) => {
        l.questions.pool[5].table = { format: 'player', show: ['dealer'], named: [] };
        delete l.questions.pool[5].formats;
      }),
    ).toMatch(/"LJ" exists only at nine seats\. Set "formats" to \["9max"\]/);
    expect(only((l) => (l.steps[1].answer = { seat: 'UTG+1' }))).toMatch(/exists only at nine seats/);
    const lesson = fixture();
    lesson.steps[1].table.format = '9max';
    lesson.steps[1].answer = { seat: 'UTG+1' };
    expect(problems(lesson)).toEqual([]);
  });

  it('checks the formats list', () => {
    for (const formats of [[], ['6max', '6max'], ['5max'], '9max', [9]]) {
      const lesson = fixture();
      lesson.questions.pool[5].formats = formats;
      expect(problems(lesson)[0].message).toMatch(/^must list "6max", "9max" or both, once each/);
    }
  });
});

describe('choice answers', () => {
  it('needs two to six distinct options', () => {
    expect(only((l) => (l.steps[3].options = ['3']))).toMatch(/> options: needs 2 to 6 options \(has 1\)/);
    expect(only((l) => (l.steps[3].options = ['2', '3', '4', '5', '6', '7', '8']))).toMatch(/needs 2 to 6 options \(has 7\)/);
    expect(only((l) => (l.steps[3].options = ['3', '3', '4']))).toMatch(/two options with the same text/);
    expect(only((l) => (l.steps[3].options = ['3', '', '4']))).toMatch(/options\[2\]: must be text of 1 to 80/);
    expect(only((l) => (l.steps[3].options = ['3', 3, '4']))).toMatch(/options\[2\]: must be text/);
    expect(only((l) => delete l.steps[3].options)).toMatch(/options: must be a list/);
  });

  it('checks the key against the options', () => {
    expect(only((l) => (l.questions.pool[2].answer = { key: 3 }))).toMatch(/answer.key: must be a whole number from 0 to 2/);
    expect(only((l) => (l.questions.pool[2].answer = { key: -1 }))).toMatch(/answer.key/);
    expect(only((l) => (l.questions.pool[2].answer = { key: '1' }))).toMatch(/answer.key/);
    expect(only((l) => (l.questions.pool[2].answer = { key: 1.5 }))).toMatch(/answer.key/);
    expect(only((l) => (l.questions.pool[2].answer = { key: 0, rule: 'playersToAct' }))).toMatch(/answer.rule: unknown field/);
  });

  it('refuses answers that are not a key or the playersToAct rule', () => {
    expect(only((l) => (l.steps[3].answer = { text: '3' }))).toMatch(/> answer: must be \{"key"/);
    expect(only((l) => (l.steps[3].answer = { rule: 'playersToAct' }))).toMatch(/answer.seat: must be a seat name/);
    expect(only((l) => (l.steps[3].answer = { rule: 'firstToAct', street: 'preflop' }))).toMatch(/> answer: must be/);
  });

  it('does not accept a formula answer until poker-maths.ts adds it to the format', () => {
    expect(only((l) => (l.steps[3].answer = { formula: 'potOdds', inputs: { pot: 12, call: 4 } }))).toMatch(
      /answer: must be \{"key"/,
    );
  });

  it('needs a right option for a playersToAct rule at every table size', () => {
    const utg = (options: string[], formats?: string[]) => {
      const lesson = fixture();
      Object.assign(lesson.steps[3], { options, answer: { rule: 'playersToAct', seat: 'UTG' } });
      if (formats) {
        lesson.steps.splice(3, 1);
        lesson.questions.pool[2] = { kind: 'choice', ask: 'q', why: 'w', formats, options, answer: { rule: 'playersToAct', seat: 'UTG' } };
      }
      return problems(lesson).map((i) => i.message);
    };
    expect(utg(['2', '3', '4']).join(' ')).toMatch(/has no option "5", the number of players still to act after UTG at six seats/);
    expect(utg(['5', '8', '3'])).toEqual([]);
    const sixOnly = utg(['5', '6', '7']);
    expect(sixOnly).toHaveLength(1);
    expect(sixOnly[0]).toMatch(/no option "8".*at nine seats/);
    expect(utg(['5', '6', '7'], ['6max'])).toEqual([]);
  });

  it('accepts CO with 2, 3 and 4 at both sizes', () => {
    expect(problems(fixture())).toEqual([]);
  });
});

describe('seats still in the hand', () => {
  const tap = (table: Json, answer: Json) => {
    const lesson = fixture();
    Object.assign(lesson.steps[1], { table: { show: ['dealer'], named: [], ...table }, answer });
    delete lesson.steps[1].table.namedOnRight;
    return problems(lesson).map((i) => `${i.path}: ${i.message}`);
  };

  it('refuses an answer seat that has folded', () => {
    expect(tap({ format: 'player', inHand: ['BTN', 'BB'] }, { seat: 'UTG' })).toEqual([
      'step 2 "The button" > answer.seat: "UTG" has folded at this table (it is not in table.inHand)',
    ]);
    expect(tap({ format: 'player', inHand: ['BTN', 'BB'] }, { seat: 'BB' })).toEqual([]);
  });

  it('needs two seats for a who-acts rule', () => {
    expect(tap({ format: 'player', inHand: ['BTN'] }, { rule: 'firstToAct', street: 'postflop' })).toEqual([
      'step 2 "The button" > table.inHand: needs at least two seats in table.inHand for a "who acts" question',
    ]);
    expect(tap({ format: 'player', inHand: ['BTN', 'SB'] }, { rule: 'firstToAct', street: 'postflop' })).toEqual([]);
  });
});

describe('table sizes', () => {
  it('refuses formats that disagree with the question table', () => {
    const lesson = fixture();
    lesson.questions.pool[0].table = { format: '6max' };
    lesson.questions.pool[0].formats = ['9max'];
    const found = problems(lesson).map((i) => i.message);
    expect(found).toContain('lists 9max but table.format is "6max"; remove one');
  });

  it('tells a step author to set table.format, not formats', () => {
    const lesson = fixture();
    lesson.steps[1].answer = { seat: 'LJ' };
    const found = problems(lesson).map((i) => i.message).join(' ');
    expect(found).toContain('Set table.format to "9max", or use a seat every table has');
    expect(found).not.toContain('Set "formats"');
  });

  it('counts the pool per table size', () => {
    const lesson = fixture();
    const base = lesson.questions.pool[2];
    lesson.questions.pool = [base, { ...base, ask: 'b' }, { ...base, ask: 'c', formats: ['9max'] }, { ...base, ask: 'd', formats: ['9max'] }, { ...base, ask: 'e', formats: ['9max'] }];
    lesson.questions.ask = 4;
    const found = problems(lesson).map((i) => i.message);
    expect(found).toEqual(['has only 2 questions that can be asked at six seats, but "ask" is 4']);
  });
});

describe('hidden characters', () => {
  it('refuses control and invisible characters in text', () => {
    for (const mark of [String.fromCharCode(0), String.fromCharCode(0x202e), String.fromCharCode(0x2028), String.fromCharCode(0xad)]) {
      const lesson = fixture();
      lesson.steps[0].text = `Read${mark}this`;
      const found = problems(lesson).map((i) => i.message);
      expect(found, String(mark.charCodeAt(0))).toContain('contains a hidden or control character at position 4');
    }
  });
});

describe('screens in the index', () => {
  it('only names screens the app knows', () => {
    expect(validateBasicsIndex({ lessons: [], screens: { learn: [] } }).errors).toEqual([]);
    const found = validateBasicsIndex({ lessons: [], screens: { lern: [] } }).errors.map((i) => i.message);
    expect(found.join(' ')).toMatch(/is not a screen the app knows: "learn"/);
  });
});

describe('grid answers', () => {
  it('needs hands or a pick, not both and not neither', () => {
    expect(only((l) => (l.steps[4].answer = {}))).toMatch(/exactly one of "hands"/);
    expect(only((l) => (l.steps[4].answer = { hands: ['77'], pick: 'pair' }))).toMatch(/exactly one of "hands"/);
    for (const pick of HAND_KINDS) {
      const lesson = fixture();
      lesson.steps[4].answer = { pick };
      lesson.steps[4].grid = { seat: 'UTG' };
      expect(problems(lesson)).toEqual([]);
    }
    expect(only((l) => (l.steps[4].answer = { pick: 'broadway' }))).toMatch(/answer.pick: must be one of/);
  });

  it('checks every named hand', () => {
    expect(only((l) => (l.steps[4].answer = { hands: ['KAs'] }))).toMatch(/"KAs" is not a starting hand/);
    expect(only((l) => (l.steps[4].answer = { hands: ['77s'] }))).toMatch(/not a starting hand/);
    expect(only((l) => (l.steps[4].answer = { hands: ['AKs', 'AKs'] }))).toMatch(/lists the same hand twice/);
    expect(only((l) => (l.steps[4].answer = { hands: [] }))).toMatch(/must be a list of 1 to 5 hands/);
    expect(only((l) => (l.steps[4].answer = { hands: ['AA', 'KK', 'QQ', 'JJ', 'TT', '99'] }))).toMatch(/1 to 5 hands/);
    expect(only((l) => (l.steps[4].answer = { hands: [77] }))).toMatch(/"77" is not a starting hand/);
    const good = fixture();
    good.steps[4].answer = { hands: ['AKs', '77', 'T9o'] };
    expect(problems(good)).toEqual([]);
  });

  it('checks a chart read', () => {
    expect(only((l) => (l.steps[5].answer.chart = 'ev'))).toMatch(/answer.chart: must be "raiseOrFold"/);
    expect(only((l) => (l.steps[5].answer.seat = 'BB'))).toMatch(/the big blind has no opening chart/);
    expect(only((l) => (l.steps[5].answer.seat = 'LJ'))).toMatch(/exists only at nine seats/);
    expect(only((l) => (l.steps[5].answer.extra = 1))).toMatch(/answer.extra: unknown field/);
  });
});

describe('the question pool', () => {
  it('must hold at least as many questions as it asks', () => {
    const found = (() => {
      const lesson = fixture();
      lesson.questions.ask = 10;
      return problems(lesson).map((i) => i.message);
    })();
    expect(found).toContain('has 9 questions but "ask" is 10; the pool must hold at least as many as are asked');
    expect(only((l) => (l.questions.ask = 0))).toMatch(/questions.ask: must be a whole number from 1 to 10/);
    expect(only((l) => (l.questions.ask = '4'))).toMatch(/questions.ask/);
    expect(only((l) => (l.questions.pool = {}))).toMatch(/questions.pool: must be a list/);
    expect(only((l) => (l.questions.extra = 1))).toMatch(/questions.extra: unknown field/);
    expect(only((l) => (l.questions = []))).toMatch(/questions: must be an object/);
  });

  it('names the question in every problem', () => {
    const lesson = fixture();
    lesson.questions.pool[2].why = '';
    const [issue] = problems(lesson);
    expect(issue.path).toBe('question 3 of the pool "Which seat is one before the button?" > why');
  });

  it('shortens a long question in the path', () => {
    const lesson = fixture();
    lesson.questions.pool[0].ask = 'x'.repeat(100);
    lesson.questions.pool[0].why = '';
    expect(problems(lesson)[0].path).toBe(`question 1 of the pool "${'x'.repeat(37)}..." > why`);
  });

  it('refuses a kind a question cannot be', () => {
    expect(only((l) => (l.questions.pool[0].kind = 'text'))).toMatch(/> kind: must be one of "table-tap", "grid-find", "grid-read", "choice"/);
    expect(only((l) => (l.questions.pool[0].kind = 'table-order'))).toMatch(/> kind: must be one of/);
    expect(only((l) => (l.questions.pool[0] = null))).toMatch(/^question 1 of the pool: must be an object/);
  });

  it('refuses fields that belong to steps', () => {
    expect(only((l) => (l.questions.pool[0].heading = 'x'))).toMatch(/> heading: unknown field/);
    expect(only((l) => (l.questions.pool[0].onRight = 'x'))).toMatch(/> onRight: unknown field/);
    expect(only((l) => delete l.questions.pool[0].why)).toMatch(/> why: must be a non-empty/);
  });
});

describe('hostile lesson values', () => {
  const hostile: unknown[] = [
    JSON.parse('{"__proto__": {"polluted": true}, "id": "a"}'),
    JSON.parse('{"constructor": {"prototype": {"x": 1}}}'),
    JSON.parse('{"steps": [{"__proto__": {"kind": "text"}}], "questions": {"__proto__": 1}}'),
    { steps: Array.from({ length: 5000 }, () => ({ kind: 'text' })) },
    { id: 'a'.repeat(1_000_000), title: 'b'.repeat(1_000_000) },
    { steps: [[[[[[[[[[]]]]]]]]]] },
    { questions: { ask: Number.MAX_SAFE_INTEGER, pool: [null, undefined, 1, 'x', [], {}] } },
    { minutes: Number.POSITIVE_INFINITY, needs: [Symbol.iterator.toString(), {}, [], null] },
  ];

  it('never throws and always reports a problem', () => {
    for (const value of hostile) {
      expect(() => validateLesson(value)).not.toThrow();
      expect(validateLesson(value).valid).toBe(false);
    }
  });

  it('does not touch Object.prototype', () => {
    for (const value of hostile) validateLesson(value);
    expect(({} as Json).polluted).toBeUndefined();
    expect(({} as Json).x).toBeUndefined();
  });

  it('reports an own "__proto__" key as an unknown field', () => {
    const found = problems(JSON.parse('{"__proto__": {"a": 1}}'));
    expect(found.some((f) => f.path === '__proto__' && /unknown field/.test(f.message))).toBe(true);
  });

  it('does not stop on a deeply nested answer', () => {
    const lesson = fixture();
    let deep: unknown = 1;
    for (let i = 0; i < 2000; i += 1) deep = { deep };
    lesson.steps[1].answer = deep;
    expect(() => validateLesson(lesson)).not.toThrow();
    expect(problems(lesson).length).toBeGreaterThan(0);
  });
});

describe('index.json', () => {
  const good = { lessons: ['seats', 'chart'], screens: { learn: ['seats', 'chart'] } };

  it('accepts a ladder and screen lists', () => {
    expect(validateBasicsIndex(good).valid).toBe(true);
    expect(validateBasicsIndex({ lessons: [], screens: {} }).valid).toBe(true);
  });

  it('refuses the wrong shape', () => {
    for (const value of [null, [], 'x', 3]) expect(validateBasicsIndex(value).errors[0].path).toBe('index');
    expect(validateBasicsIndex({ lessons: 'seats', screens: {} }).errors[0].message).toMatch(/must be a list of lesson ids/);
    expect(validateBasicsIndex({ lessons: ['a', 'a'], screens: {} }).errors[0].message).toMatch(/same lesson twice/);
    expect(validateBasicsIndex({ lessons: ['A'], screens: {} }).errors[0].path).toBe('lessons[1]');
    expect(validateBasicsIndex({ lessons: [] }).errors[0].path).toBe('screens');
    expect(validateBasicsIndex({ lessons: [], screens: {}, order: [] }).errors[0].message).toMatch(/unknown field/);
    expect(validateBasicsIndex({ lessons: [], screens: { learn: 'seats' } }).errors[0].path).toBe('screens.learn');
    expect(validateBasicsIndex({ lessons: [], screens: { 'Bad Key': [] } }).errors.length).toBeGreaterThan(0);
  });

  it('does not throw on a prototype key', () => {
    const polluted = JSON.parse('{"lessons": [], "screens": {"__proto__": ["x"]}}');
    expect(() => validateBasicsIndex(polluted)).not.toThrow();
    expect(validateBasicsIndex(polluted).valid).toBe(false);
  });
});

describe('a content folder', () => {
  function folder(extra: Record<string, string> = {}, index: unknown = { lessons: ['fixture-lesson'], screens: { learn: ['fixture-lesson'] } }) {
    return { 'index.json': JSON.stringify(index), 'fixture-lesson.json': FIXTURE_TEXT, ...extra };
  }
  const messages = (files: Record<string, string>) => checkBasicsFiles(files).map((i) => `${i.file} ${i.path}: ${i.message}`);

  it('passes with the fixture lesson and with the real content', () => {
    expect(checkBasicsFiles(folder())).toEqual([]);
    const real: Record<string, string> = {};
    for (const name of readdirSync(BASICS_DIR).filter((n) => n.endsWith('.json'))) {
      real[name] = readFileSync(join(BASICS_DIR, name), 'utf8');
    }
    expect(checkBasicsFiles(real)).toEqual([]);
  });

  it('says which file a step problem is in', () => {
    const lesson = fixture();
    lesson.steps[1].answer = { seat: 'XX' };
    const found = checkBasicsFiles(folder({ 'fixture-lesson.json': JSON.stringify(lesson) }));
    expect(found).toHaveLength(1);
    expect(found[0].file).toBe('fixture-lesson.json');
    expect(found[0].path).toBe('step 2 "The button" > answer.seat');
  });

  it('reports a missing index', () => {
    expect(messages({ 'fixture-lesson.json': FIXTURE_TEXT })).toEqual(['index.json file: is missing. It lists the lessons in ladder order']);
  });

  it('reports text that is not JSON, in the file that has it', () => {
    expect(messages(folder({ 'fixture-lesson.json': '{ "id": ' }))[0]).toMatch(/^fixture-lesson\.json file: is not valid JSON/);
    const brokenIndex = { 'index.json': '[1,', 'fixture-lesson.json': FIXTURE_TEXT };
    expect(messages(brokenIndex)[0]).toMatch(/^index\.json file: is not valid JSON/);
  });

  it('wants the id to match the file name and the file to be in the ladder', () => {
    expect(messages(folder({ 'other.json': FIXTURE_TEXT }))).toEqual(
      expect.arrayContaining([
        'other.json id: is "fixture-lesson" but the file is named other.json; rename one so they match',
        'other.json file: is not listed in index.json; add "other" to "lessons" or delete the file',
      ]),
    );
  });

  it('reports a listed lesson with no file', () => {
    const found = messages(folder({}, { lessons: ['fixture-lesson', 'ghost'], screens: {} }));
    expect(found).toEqual(['index.json lessons "ghost": is listed but ghost.json does not exist']);
  });

  it('checks the screen lists against the ladder', () => {
    const found = messages(folder({}, { lessons: ['fixture-lesson'], screens: { learn: ['ghost'] } }));
    expect(found).toEqual(['index.json screens.learn: "ghost" is not in "lessons"']);
  });

  it('keeps every need earlier in the ladder', () => {
    const late = { ...fixture(), id: 'second', needs: ['fixture-lesson'] };
    const early = { ...fixture(), id: 'fixture-lesson', needs: ['second'] };
    const files = {
      'index.json': JSON.stringify({ lessons: ['fixture-lesson', 'second'], screens: {} }),
      'fixture-lesson.json': JSON.stringify(early),
      'second.json': JSON.stringify(late),
    };
    expect(messages(files)).toEqual([
      'fixture-lesson.json needs: "second" comes after this lesson in the ladder; move it earlier or drop the need',
    ]);
    const unknown = { ...fixture(), needs: ['nobody'] };
    expect(messages(folder({ 'fixture-lesson.json': JSON.stringify(unknown) }))).toEqual([
      'fixture-lesson.json needs: "nobody" is not in the ladder (index.json)',
    ]);
  });

  it('ignores files that are not JSON', () => {
    expect(checkBasicsFiles(folder({ 'notes.txt': 'draft' }))).toEqual([]);
  });

  it('does not throw on a file named like an Object property', () => {
    expect(() => checkBasicsFiles(folder({ '__proto__.json': FIXTURE_TEXT, 'constructor.json': '{}' }))).not.toThrow();
  });
});

describe('the validate:content script', () => {
  function run(files: Record<string, string>) {
    const dir = mkdtempSync(join(tmpdir(), 'basics-'));
    try {
      for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
      return spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it('passes on good content', () => {
    const result = run({
      'index.json': JSON.stringify({ lessons: ['fixture-lesson'], screens: {} }),
      'fixture-lesson.json': FIXTURE_TEXT,
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toMatch(/\[OK\].*1 lesson file/);
  });

  it('fails the build on a bad lesson and says which file, step and field', () => {
    const lesson = fixture();
    lesson.steps[1].answer = { seat: 'XX' };
    const result = run({
      'index.json': JSON.stringify({ lessons: ['fixture-lesson'], screens: {} }),
      'fixture-lesson.json': JSON.stringify(lesson),
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/\[FAIL\].*fixture-lesson\.json: 1 problem/);
    expect(result.stderr).toContain('step 2 "The button" > answer.seat: must be a seat name');
  });

  it('counts chart hands on the shipped six-player and nine-player charts, skipping neither', () => {
    for (const gate of [[], ['--ready-only']]) {
      const result = spawnSync(process.execPath, [SCRIPT, ...gate], { encoding: 'utf8' });
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toMatch(/\[OK\]\s+src\/content\/basics: \d+ lesson file/);
      expect(result.stdout).not.toMatch(/skipped for placeholder charts/);
    }
  });

  it('fails when the lesson folder is missing', () => {
    const result = spawnSync(process.execPath, [SCRIPT, join(tmpdir(), 'no-such-basics-folder')], { encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/Lesson folder not found/);
  });
});

describe('the release gate (ready kinds only)', () => {
  const index = JSON.stringify({ lessons: ['fixture-lesson'], screens: {} });
  const strict = (files: Record<string, string>, readyKinds?: { steps: string[]; questions: string[] }) =>
    checkBasicsFiles(files, { readyOnly: true, readyKinds }).map((i) => `${i.file} ${i.path}: ${i.message}`);
  /** The state of the app when only text and choice had widgets, so the gate can be checked whatever is ready today. */
  const EARLY = { steps: ['text', 'choice'], questions: ['choice'] };
  const ALL_READY =
    STEP_KINDS.every((kind) => READY_STEP_KINDS.includes(kind)) && QUESTION_KINDS.every((kind) => READY_QUESTION_KINDS.includes(kind));

  it('refuses a lesson that uses a kind the app cannot show yet', () => {
    const found = strict({ 'index.json': index, 'fixture-lesson.json': FIXTURE_TEXT }, EARLY);
    expect(found.some((m) => m.includes('step 2 > kind') && m.includes('"table-tap"'))).toBe(true);
    expect(found.some((m) => m.includes('step 5 > kind') && m.includes('"grid-find"'))).toBe(true);
    expect(found.some((m) => m.includes('of the pool > kind'))).toBe(true);
  });

  it('accepts a lesson made only of ready kinds', () => {
    const lesson = fixture();
    lesson.steps = lesson.steps.filter((s: Json) => EARLY.steps.includes(s.kind));
    lesson.steps.push(...lesson.steps.slice(0, 1).map((s: Json) => ({ ...s, heading: 'Again' })));
    lesson.steps.push({ ...lesson.steps[0], heading: 'And again' }, { ...lesson.steps[0], heading: 'Last' });
    lesson.questions.pool = lesson.questions.pool.filter((q: Json) => EARLY.questions.includes(q.kind));
    lesson.questions.ask = 1;
    expect(strict({ 'index.json': index, 'fixture-lesson.json': JSON.stringify(lesson) }, EARLY)).toEqual([]);
  });

  it('uses the real ready lists when none are given', () => {
    const found = strict({ 'index.json': index, 'fixture-lesson.json': FIXTURE_TEXT });
    expect(found.length === 0).toBe(ALL_READY);
  });

  it('is off by default so authors can write ahead of the widgets', () => {
    expect(checkBasicsFiles({ 'index.json': index, 'fixture-lesson.json': FIXTURE_TEXT })).toEqual([]);
  });

  it('only ever lists kinds that exist', () => {
    for (const kind of READY_STEP_KINDS) expect(STEP_KINDS).toContain(kind);
    for (const kind of READY_QUESTION_KINDS) expect(QUESTION_KINDS).toContain(kind);
  });

  it('fails the script with --ready-only and passes without it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'basics-ready-'));
    try {
      writeFileSync(join(dir, 'index.json'), index);
      writeFileSync(join(dir, 'fixture-lesson.json'), FIXTURE_TEXT);
      const lenient = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
      const gate = spawnSync(process.execPath, [SCRIPT, dir, '--ready-only'], { encoding: 'utf8' });
      expect(lenient.status, lenient.stderr).toBe(0);
      expect(gate.status, gate.stderr).toBe(ALL_READY ? 0 : 1);
      if (ALL_READY) expect(gate.stdout).toContain('release gate: every kind is ready');
      else expect(gate.stderr).toMatch(/cannot show yet/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('keeps every shipped lesson buildable', () => {
    const files: Record<string, string> = {};
    for (const name of readdirSync(BASICS_DIR)) {
      if (name.endsWith('.json')) files[name] = readFileSync(join(BASICS_DIR, name), 'utf8');
    }
    expect(strict(files)).toEqual([]);
  });
});

describe('lesson.schema.json', () => {
  const schema = JSON.parse(readFileSync(resolve(__dirname, '../../schema/lesson.schema.json'), 'utf8')) as Json;

  it('lists the same kinds, truth classes and shows as the types', () => {
    expect(schema.properties.truth.enum).toEqual([...TRUTH_CLASSES]);
    expect(schema.$defs.table.properties.show.items.enum).toEqual([...TABLE_SHOWS]);
    const stepKinds = schema.properties.steps.items.oneOf.map((ref: Json) => schema.$defs[ref.$ref.split('/').pop()].properties.kind.const);
    expect(stepKinds).toEqual([...STEP_KINDS]);
    const questionKinds = schema.properties.questions.properties.pool.items.oneOf.map(
      (ref: Json) => schema.$defs[ref.$ref.split('/').pop()].properties.kind.const,
    );
    expect(questionKinds).toEqual([...QUESTION_KINDS]);
  });
});

describe('seat names on a table', () => {
  const stepTable = (lesson: Json) => lesson.steps[1].table as Json;
  const withTable = (change: (table: Json, lesson: Json) => void) => (lesson: Json) => change(stepTable(lesson), lesson);

  it('accepts "all", a list and an empty list for named', () => {
    for (const named of ['all', ['SB', 'BB'], []]) {
      const lesson = fixture();
      lesson.steps[1].table = { format: 'player', show: ['dealer'], named };
      lesson.steps[1].answer = { rule: 'firstToAct', street: 'preflop' };
      expect(problems(lesson), JSON.stringify(named)).toEqual([]);
    }
  });

  it('refuses a bad named or namedOnRight', () => {
    expect(only(withTable((t) => (t.named = 'some')))).toMatch(/table.named: must be "all" or a list of seat names/);
    expect(only(withTable((t) => (t.named = ['Dealer'])))).toMatch(/table.named: must be a seat name/);
    expect(only(withTable((t) => (t.named = ['SB', 'SB'])))).toMatch(/table.named: lists the same seat twice/);
    expect(only(withTable((t) => (t.namedOnRight = ['LJ'])))).toMatch(/table.namedOnRight: "LJ" exists only at nine seats/);
    expect(only(withTable((t) => (t.namedOnRight = 'BTN')))).toMatch(/table.namedOnRight: must be "all" or a list/);
  });

  it('needs the D marker when some seats are unnamed', () => {
    expect(only(withTable((t) => (t.show = ['blinds'])))).toMatch(/table.show: must include "dealer" when some seats are unnamed/);
    expect(only(withTable((t) => delete t.show))).toMatch(/table.show: must include "dealer"/);
  });

  it('allows namedOnRight on a table-tap step only', () => {
    expect(only((l) => (l.questions.pool[1].table.namedOnRight = ['SB']))).toMatch(/question 2.*table.namedOnRight: is only for a "table-tap" step/);
    expect(only((l) => (l.steps[2].table.namedOnRight = ['SB']))).toMatch(/step 3.*table.namedOnRight: is only for a "table-tap" step/);
  });

  it('refuses naming a seat on a right answer when it is named already', () => {
    expect(only(withTable((t) => (t.named = ['SB'], t.namedOnRight = ['SB', 'BTN'])))).toMatch(/namedOnRight: lists a seat that is already named/);
  });

  it('refuses a table that names the seat the player must tap', () => {
    const message = /table.named: "BTN" is named before the player taps it, which gives the answer away/;
    const unnamedOnRight = (change: (t: Json) => void) => withTable((t) => (delete t.namedOnRight, change(t)));
    expect(only(unnamedOnRight((t) => delete t.named))).toMatch(message);
    expect(only(unnamedOnRight((t) => (t.named = 'all')))).toMatch(message);
    expect(only(unnamedOnRight((t) => (t.named = ['BTN', 'SB'])))).toMatch(message);
    const fine = fixture();
    stepTable(fine).named = ['SB', 'BB'];
    expect(problems(fine)).toEqual([]);
  });

  it('applies the same rule to a tap question, with or without a table', () => {
    const message = /question 6 of the pool.*table.named: "LJ" is named before the player taps it/;
    expect(only((l) => delete l.questions.pool[5].table.named)).toMatch(message);
    expect(only((l) => delete l.questions.pool[5].table)).toMatch(message);
  });

  it('does not apply the rule to a rule answer', () => {
    const lesson = fixture();
    lesson.questions.pool[0].table = { format: 'player', show: ['legend'] };
    expect(problems(lesson)).toEqual([]);
  });

  it('accepts a hero and refuses one who has folded', () => {
    const good = fixture();
    good.questions.pool[1].table = { format: 'player', show: ['dealer'], hero: 'CO' };
    expect(problems(good)).toEqual([]);
    expect(only((l) => (l.questions.pool[1].table = { format: 'player', show: ['dealer'], hero: 'LJ' }))).toMatch(/table.hero: "LJ" exists only at nine seats/);
    expect(only((l) => (l.questions.pool[1].table = { format: 'player', show: ['dealer'], hero: 'CO', inHand: ['BTN', 'SB'] }))).toMatch(/table.hero: "CO" has folded/);
  });

  it('allows a table on a choice step and a choice question', () => {
    const lesson = fixture();
    lesson.questions.pool[2].table = { format: 'player', hero: 'CO' };
    lesson.steps[3].table = { format: 'player', show: ['blinds', 'legend'] };
    expect(problems(lesson)).toEqual([]);
  });
});

describe('the board on a table', () => {
  const setBoard = (board: unknown) => (lesson: Json) => (lesson.steps[2].table.board = board);

  it('takes three to five cards', () => {
    for (const board of [['Qs', '7d', '2c'], ['Qs', '7d', '2c', 'Th'], ['Qs', '7d', '2c', 'Th', 'Ah']]) {
      const lesson = fixture();
      setBoard(board)(lesson);
      expect(problems(lesson)).toEqual([]);
    }
  });

  it('refuses the wrong count, a bad card and a repeat', () => {
    expect(only(setBoard(['Qs', '7d']))).toMatch(/table.board: must be 3 to 5 cards/);
    expect(only(setBoard(['Qs', '7d', '2c', 'Th', 'Ah', 'Kh']))).toMatch(/table.board: must be 3 to 5 cards/);
    expect(only(setBoard('Qs7d2c'))).toMatch(/table.board: must be 3 to 5 cards/);
    expect(only(setBoard(['Qs', '7d', '1c']))).toMatch(/table.board: "1c" is not a card/);
    expect(only(setBoard(['Qs', '7d', 'qs']))).toMatch(/"qs" is not a card/);
    expect(only(setBoard(['Qs', '7d', 'Qs']))).toMatch(/table.board: lists the same card twice/);
    expect(only(setBoard(['Qs', '7d', 5]))).toMatch(/"5" is not a card/);
  });
});

describe('the chart on a grid step', () => {
  it('accepts a grid on a text step, a grid-find step and a grid-find question', () => {
    const lesson = fixture();
    lesson.steps[0] = { kind: 'text', heading: 'The chart', text: 'Look at it.', grid: { seat: 'BTN', seatSwitch: true } };
    lesson.steps[4].grid = { seat: 'player' };
    lesson.questions.pool[3].grid = { seat: 'CO' };
    expect(problems(lesson)).toEqual([]);
  });

  it('checks the seat and the switch', () => {
    expect(only((l) => (l.steps[4].grid = { seat: 'BB' }))).toMatch(/grid.seat: the big blind has no opening chart/);
    expect(only((l) => (l.steps[4].grid = { seat: 'Dealer' }))).toMatch(/grid.seat: must be a seat name/);
    expect(only((l) => (l.steps[4].grid = { seat: 'LJ' }))).toMatch(/grid.seat: "LJ" exists only at nine seats\. Use a seat every table has/);
    expect(only((l) => (l.steps[4].grid = {}))).toMatch(/grid.seat: must be a seat name/);
    expect(only((l) => (l.steps[4].grid = { seat: 'CO', seatSwitch: 'yes' }))).toMatch(/grid.seatSwitch: must be true or false/);
    expect(only((l) => (l.steps[4].grid = { seat: 'CO', colour: 'red' }))).toMatch(/grid.colour: unknown field/);
    expect(only((l) => (l.steps[4].grid = 'CO'))).toMatch(/grid: must be an object/);
  });

  it('lets a nine-seat only question use a nine-seat seat', () => {
    const lesson = fixture();
    lesson.questions.pool[3].grid = { seat: 'LJ' };
    lesson.questions.pool[3].formats = ['9max'];
    expect(problems(lesson)).toEqual([]);
    expect(only((l) => (l.questions.pool[3].grid = { seat: 'LJ' }))).toMatch(/grid.seat: "LJ" exists only at nine seats\. Set "formats"/);
  });

  it('keeps a text step to one picture, and keeps grids off other kinds', () => {
    expect(
      only((l) => {
        l.steps[0].table = { format: 'player' };
        l.steps[0].grid = { seat: 'CO' };
      }),
    ).toMatch(/step 1.*grid: a text step shows a table or a grid, not both/);
    expect(only((l) => (l.steps[5].grid = { seat: 'CO' }))).toMatch(/step 6.*grid: unknown field/);
    expect(only((l) => (l.steps[1].grid = { seat: 'CO' }))).toMatch(/step 2.*grid: unknown field/);
    expect(only((l) => (l.questions.pool[4].grid = { seat: 'CO' }))).toMatch(/grid: unknown field/);
  });

  it('needs a chart for the picks that read it', () => {
    for (const pick of ['mixed', 'close']) {
      expect(only((l) => (l.steps[4].answer = { pick })), pick).toMatch(
        new RegExp(`answer.pick: "pick": "${pick}" reads the chart, so the step needs "grid": \\{"seat": \\.\\.\\.\\}`),
      );
      expect(only((l) => (l.questions.pool[3].answer = { pick })), pick).toMatch(/reads the chart/);
      const lesson = fixture();
      lesson.steps[4].answer = { pick };
      lesson.steps[4].grid = { seat: 'CO' };
      expect(problems(lesson)).toEqual([]);
    }
    for (const pick of ['pair', 'suited', 'offsuit']) {
      const lesson = fixture();
      lesson.steps[4].answer = { pick };
      expect(problems(lesson)).toEqual([]);
    }
  });
});

describe('counting the hands a chart question draws from', () => {
  const hands = (raise: number, close = false) => ({ raise, call: 0, fold: 100 - raise, ...(close ? { close: true } : {}) });
  /** A chart with `raises` clear raises, `folds` clear folds, `mixes` mixed hands and `closes` close hands. */
  function chart(raises: number, folds: number, mixes = 0, closes = 0) {
    const names = ALL_HANDS.slice();
    const out: Record<string, ReturnType<typeof hands>> = {};
    for (let i = 0; i < raises; i += 1) out[names.pop() as string] = hands(100);
    for (let i = 0; i < folds; i += 1) out[names.pop() as string] = hands(0);
    for (let i = 0; i < mixes; i += 1) out[names.pop() as string] = hands(60);
    for (let i = 0; i < closes; i += 1) out[names.pop() as string] = hands(40, true);
    return out;
  }
  const messages = (lesson: Json, lookup: Parameters<typeof chartIssues>[1]) =>
    chartIssues(lesson, lookup).map((i) => `${i.path}: ${i.message}`);

  it('needs five clear raises and five clear folds for a raise-or-fold question', () => {
    expect(messages(fixture(), () => chart(5, 5, 1, 1))).toEqual([]);
    const found = messages(fixture(), () => chart(4, 9));
    expect(found.some((m) => m.includes('step 6') && m.includes('only 4 of the clear raises and clear folds'))).toBe(true);
    expect(found.some((m) => m.includes('question') && m.includes('From the cutoff'))).toBe(true);
    expect(messages(fixture(), () => chart(9, 4)).length).toBeGreaterThan(0);
  });

  it('does not count a close hand or a mixed hand as clear', () => {
    expect(messages(fixture(), () => chart(4, 9, 3, 3)).length).toBeGreaterThan(0);
    const closeRaise = chart(4, 9);
    closeRaise['72o'] = hands(100, true);
    expect(messages(fixture(), () => closeRaise).length).toBeGreaterThan(0);
  });

  it('needs at least one hand of the kind for a mixed or close pick', () => {
    const lesson = fixture();
    expect(messages(lesson, () => chart(5, 5, 0)).some((m) => m.includes('mixed hands'))).toBe(true);
    expect(messages(lesson, () => chart(5, 5, 1)).some((m) => m.includes('mixed hands'))).toBe(false);
    lesson.steps[4].answer = { pick: 'close' };
    lesson.steps[4].grid = { seat: 'CO' };
    expect(messages(lesson, () => chart(5, 5, 1, 0)).some((m) => m.includes('close hands'))).toBe(true);
    expect(messages(lesson, () => chart(5, 5, 1, 1)).some((m) => m.includes('close hands'))).toBe(false);
  });

  it('checks every seat for a grid on "player"', () => {
    const lesson = fixture();
    lesson.steps[4].answer = { pick: 'mixed' };
    lesson.steps[4].grid = { seat: 'player' };
    const seen: string[] = [];
    chartIssues(lesson, (format, seat) => {
      seen.push(`${format}:${seat}`);
      return chart(5, 5, 1);
    });
    expect(seen).toContain('6max:UTG');
    expect(seen).toContain('6max:SB');
    expect(seen).toContain('9max:LJ');
    expect(seen).not.toContain('6max:LJ');
    expect(seen.some((s) => s.endsWith(':BB'))).toBe(false);
  });

  it('skips a chart it has none for, and only looks at the sizes a question can be asked at', () => {
    expect(chartIssues(fixture(), () => undefined)).toEqual([]);
    const lesson = fixture();
    lesson.questions.pool[4].formats = ['9max'];
    lesson.questions.pool[4].answer.seat = 'LJ';
    const seen: string[] = [];
    chartIssues(lesson, (format, seat) => {
      if (seat === 'LJ') seen.push(format);
      return chart(5, 5, 1);
    });
    expect(seen).toEqual(['9max']);
  });

  it('is run by the folder check when it is given charts', () => {
    const index = JSON.stringify({ lessons: ['fixture-lesson'], screens: {} });
    const found = checkBasicsFiles({ 'index.json': index, 'fixture-lesson.json': FIXTURE_TEXT }, { charts: () => chart(1, 1) });
    expect(found.some((i) => i.file === 'fixture-lesson.json' && i.message.includes('chart for'))).toBe(true);
  });

  it('passes the fixture on the real six-seat charts', () => {
    const real: PreflopDataset = REAL_SIX;
    const lookup = (format: string, seat: string) =>
      format === '6max' ? real.charts.find((c) => c.situation === 'open' && c.heroSeat === seat && c.openSizeBb === 2.5)?.hands : undefined;
    expect(messages(fixture(), lookup)).toEqual([]);
  });

  it('shows why a part red pick needs a seat with such a hand: the small blind has none on the real 2bb chart', () => {
    const lesson = fixture();
    lesson.steps[4].answer = { pick: 'mixed' };
    lesson.steps[4].grid = { seat: 'SB' };
    const lookup = (format: string, seat: string) =>
      format === '6max' ? REAL_SIX.charts.find((c) => c.situation === 'open' && c.heroSeat === seat && c.openSizeBb === 2)?.hands : undefined;
    expect(messages(lesson, lookup).join(' ')).toMatch(/six-seat chart for SB has only 0 of the mixed hands/);
  });
});

describe('chart hand rules', () => {
  it('uses the same raise share as the app', () => {
    for (const f of [{ raise: 30, call: 0, fold: 70 }, { raise: 60, allin: 50, call: 0, fold: 0 }, { raise: 0, call: 0, fold: 100 }]) {
      expect(raisePercent(f)).toBe(raiseFrequency(f));
    }
  });

  it('draws the clear, mixed and close lines where the plan puts them', () => {
    const chartHands = {
      AA: { raise: 100, call: 0, fold: 0 },
      A5o: { raise: 99.5, call: 0, fold: 0.5 },
      A4o: { raise: 99.4, call: 0, fold: 0.6 },
      K7s: { raise: 93, call: 0, fold: 7 },
      Q8s: { raise: 28, call: 0, fold: 72 },
      J9s: { raise: 5, call: 0, fold: 95 },
      T9s: { raise: 0.5, call: 0, fold: 99.5 },
      '72o': { raise: 0, call: 0, fold: 100 },
      '83o': { raise: 100, call: 0, fold: 0, close: true },
      '94o': { raise: 0, call: 0, fold: 100, close: true },
    };
    expect(clearRaiseHands(chartHands).sort()).toEqual(['A5o', 'AA']);
    expect(clearFoldHands(chartHands).sort()).toEqual(['72o', 'T9s']);
    expect(mixedHands(chartHands).sort()).toEqual(['K7s', 'Q8s']);
    expect(closeHands(chartHands).sort()).toEqual(['83o', '94o']);
  });
});

describe('listing the hand-typed answers', () => {
  const index = JSON.stringify({ lessons: ['fixture-lesson'], screens: {} });

  it('lists each key answer with its place and the option it picks', () => {
    const keys = listKeyAnswers({ 'index.json': index, 'fixture-lesson.json': FIXTURE_TEXT });
    expect(keys).toEqual([
      {
        file: 'fixture-lesson.json',
        path: 'question 3 of the pool "Which seat is one before the button?"',
        ask: 'Which seat is one before the button?',
        option: 'Cutoff',
        number: 2,
        of: 3,
        options: ['Hijack', 'Cutoff', 'Small blind'],
      },
    ]);
  });

  it('lists a key in a step, and leaves out computed answers and broken files', () => {
    const lesson = fixture();
    lesson.steps[3].answer = { key: 2 };
    lesson.steps[3].options = ['1', '2', '3'];
    const keys = listKeyAnswers({ 'index.json': index, 'fixture-lesson.json': JSON.stringify(lesson), 'broken.json': '{', 'list.json': '[]' });
    expect(keys.map((k) => k.path)).toEqual(['step 4 "Count the seats"', 'question 3 of the pool "Which seat is one before the button?"']);
    expect(listKeyAnswers({ 'index.json': index, 'fixture-lesson.json': JSON.stringify({ ...lesson, steps: 'x', questions: [] }) })).toEqual([]);
  });

  it('is printed by validate:content --keys, and does not change the result', () => {
    const dir = mkdtempSync(join(tmpdir(), 'basics-keys-'));
    try {
      writeFileSync(join(dir, 'index.json'), index);
      writeFileSync(join(dir, 'fixture-lesson.json'), FIXTURE_TEXT);
      const plain = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
      const listed = spawnSync(process.execPath, [SCRIPT, dir, '--keys'], { encoding: 'utf8' });
      expect(plain.stdout).not.toContain('Hand-typed answers');
      expect(listed.status, listed.stderr).toBe(0);
      expect(listed.stdout).toContain('Hand-typed answers for the content review: 1');
      expect(listed.stdout).toContain('fixture-lesson.json  question 3 of the pool');
      expect(listed.stdout).toContain('option 2 of 3, "Cutoff"');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('says so when the folder has none', () => {
    const dir = mkdtempSync(join(tmpdir(), 'basics-nokeys-'));
    try {
      writeFileSync(join(dir, 'index.json'), JSON.stringify({ lessons: [], screens: {} }));
      const listed = spawnSync(process.execPath, [SCRIPT, dir, '--keys'], { encoding: 'utf8' });
      expect(listed.stdout).toContain('Hand-typed answers for the content review: 0');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('lesson.schema.json matches the new fields', () => {
  const schema = JSON.parse(readFileSync(resolve(__dirname, '../../schema/lesson.schema.json'), 'utf8')) as Json;

  it('lists the table fields, hand kinds and grid fields of the types', () => {
    expect(Object.keys(schema.$defs.table.properties).sort()).toEqual(
      ['board', 'format', 'hero', 'inHand', 'named', 'namedOnRight', 'show'],
    );
    expect(schema.$defs.gridFindAnswer.oneOf[1].properties.pick.enum).toEqual([...HAND_KINDS]);
    expect(Object.keys(schema.$defs.grid.properties)).toEqual(['seat', 'seatSwitch']);
    for (const name of ['textStep', 'gridFindStep', 'gridFindQuestion']) {
      expect(schema.$defs[name].properties.grid.$ref ?? schema.$defs[name].properties.grid).toBeTruthy();
    }
    for (const name of ['choiceStep', 'choiceQuestion']) expect(schema.$defs[name].properties.table).toBeTruthy();
  });

  it('allows the fields the validator allows, per kind', () => {
    const schemaFields = (name: string) => Object.keys(schema.$defs[name].properties).sort();
    expect(schemaFields('tableTapStep')).toEqual([...STEP_FIELDS['table-tap']].sort());
    expect(schemaFields('textStep')).toEqual([...STEP_FIELDS.text].sort());
    expect(schemaFields('gridFindStep')).toEqual([...STEP_FIELDS['grid-find']].sort());
    expect(schemaFields('choiceStep')).toEqual([...STEP_FIELDS.choice].sort());
    expect(schemaFields('gridFindQuestion')).toEqual([...QUESTION_FIELDS['grid-find']].sort());
    expect(schemaFields('choiceQuestion')).toEqual([...QUESTION_FIELDS.choice].sort());
  });
});
