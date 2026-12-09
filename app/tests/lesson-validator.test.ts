import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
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
  checkBasicsFiles,
  validateBasicsIndex,
  validateLesson,
  type ValidationIssue,
} from '@schema/validate-lesson';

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
    expect(only((l) => (l.steps[1].table.show = ['sparkles']))).toMatch(/> table.show: each entry must be/);
    expect(only((l) => (l.steps[1].table.show = []))).toMatch(/> table.show: must be a non-empty list/);
    expect(only((l) => (l.steps[1].table.colour = 'red'))).toMatch(/> table.colour: unknown field/);
  });

  it('knows what a table can show', () => {
    for (const show of TABLE_SHOWS) {
      const lesson = fixture();
      lesson.steps[1].table.show = [show];
      expect(problems(lesson)).toEqual([]);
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
    expect(only((l) => delete l.questions.pool[5].formats)).toMatch(/"LJ" exists only at nine seats\. Set "formats" to \["9max"\]/);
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
    Object.assign(lesson.steps[1], { table, answer });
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
      lesson.questions.ask = 7;
      return problems(lesson).map((i) => i.message);
    })();
    expect(found).toContain('has 6 questions but "ask" is 7; the pool must hold at least as many as are asked');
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

  it('fails when the lesson folder is missing', () => {
    const result = spawnSync(process.execPath, [SCRIPT, join(tmpdir(), 'no-such-basics-folder')], { encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/Lesson folder not found/);
  });
});

describe('the release gate (ready kinds only)', () => {
  const index = JSON.stringify({ lessons: ['fixture-lesson'], screens: {} });
  const strict = (files: Record<string, string>) =>
    checkBasicsFiles(files, { readyOnly: true }).map((i) => `${i.file} ${i.path}: ${i.message}`);

  it('refuses a lesson that uses a kind the app cannot show yet', () => {
    const found = strict({ 'index.json': index, 'fixture-lesson.json': FIXTURE_TEXT });
    expect(found.some((m) => m.includes('step 2 > kind') && m.includes('"table-tap"'))).toBe(true);
    expect(found.some((m) => m.includes('step 5 > kind') && m.includes('"grid-find"'))).toBe(true);
    expect(found.some((m) => m.includes('of the pool > kind'))).toBe(true);
  });

  it('accepts a lesson made only of ready kinds', () => {
    const lesson = fixture();
    lesson.steps = lesson.steps.filter((s: Json) => READY_STEP_KINDS.includes(s.kind));
    lesson.steps.push(...lesson.steps.slice(0, 1).map((s: Json) => ({ ...s, heading: 'Again' })));
    lesson.steps.push({ ...lesson.steps[0], heading: 'And again' }, { ...lesson.steps[0], heading: 'Last' });
    lesson.questions.pool = lesson.questions.pool.filter((q: Json) => READY_QUESTION_KINDS.includes(q.kind));
    lesson.questions.ask = 1;
    expect(strict({ 'index.json': index, 'fixture-lesson.json': JSON.stringify(lesson) })).toEqual([]);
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
      expect(gate.status).toBe(1);
      expect(gate.stderr).toMatch(/cannot show yet/);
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
