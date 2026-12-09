import type { Lesson, TruthClass } from '@schema/lesson.types';

/**
 * The ladder as the basics home shows it: ten rungs, the lessons that exist and the ones still to
 * be written. The state of each rung comes from which lessons exist and which are passed; no
 * state is stored. Pure, so the tests can run it on any ladder.
 */

export interface RungInfo {
  id: string;
  title: string;
  /** The one idea, in one line. */
  idea: string;
  minutes: number;
  truth: TruthClass;
}

/** The ten rungs of the plan (section 3.2 and screen M3). A lesson file, when there is one, is the source of truth for its own text. */
export const PLANNED_RUNGS: readonly RungInfo[] = [
  { id: 'seats', title: 'Seats and who acts when', idea: "Your seat's name, and when it is your turn.", minutes: 3, truth: 'rules' },
  { id: 'chart', title: 'How to read a chart', idea: 'Find your hand on the grid and read what to do.', minutes: 4, truth: 'rules' },
  { id: 'made-hands', title: 'What beats what', idea: 'Hand ranks, top pair, kickers.', minutes: 3, truth: 'rules' },
  { id: 'equity', title: 'Equity: your share of the pot', idea: 'How often a hand wins if all the cards come.', minutes: 4, truth: 'exact' },
  { id: 'outs', title: 'Draws and outs', idea: 'Count the cards that make your hand.', minutes: 4, truth: 'exact' },
  { id: 'pot-odds', title: 'Pot odds: the price of a call', idea: 'When a call makes money.', minutes: 4, truth: 'exact' },
  { id: 'fold-equity', title: 'Fold equity: how often a bet must work', idea: 'The two ways a bet wins.', minutes: 4, truth: 'exact' },
  { id: 'bluff-ratio', title: 'Bluffs and value bets', idea: 'How many bluffs a bet size allows.', minutes: 4, truth: 'exact' },
  { id: 'mdf', title: 'MDF: how often to defend', idea: 'Why you cannot fold every time.', minutes: 5, truth: 'exact' },
  { id: 'cbet', title: 'C-bet frequencies', idea: 'How often the raiser bets the flop.', minutes: 5, truth: 'solver' },
];

/**
 * - `done`: passed.
 * - `next`: the first lesson to do. There is at most one.
 * - `open`: ready to start but not the next one (an earlier rung was skipped).
 * - `locked`: waits for an earlier lesson, named in `after`.
 * - `later`: not written yet.
 */
export type RungState = 'done' | 'next' | 'open' | 'locked' | 'later';

export interface Rung extends RungInfo {
  /** 1 for the first rung. */
  number: number;
  state: RungState;
  /** For a locked rung: the number of the lesson to pass first. */
  after?: number;
}

export interface LadderInput {
  /** Ids of the lessons that exist, in ladder order. */
  ladder: readonly string[];
  /** Text of a lesson that exists. */
  lessonOf: (id: string) => Lesson | undefined;
  isPassed: (id: string) => boolean;
}

function infoOf(lesson: Lesson): RungInfo {
  const { id, title, idea, minutes, truth } = lesson;
  return { id, title, idea, minutes, truth };
}

/** The planned rungs in order, then any lesson that exists but is not planned, in ladder order. */
function rungInfos({ ladder, lessonOf }: LadderInput): RungInfo[] {
  const planned = new Set(PLANNED_RUNGS.map((rung) => rung.id));
  const extra = ladder.filter((id) => !planned.has(id)).flatMap((id) => lessonOf(id) ?? []);
  const own = (rung: RungInfo): RungInfo => {
    const lesson = ladder.includes(rung.id) ? lessonOf(rung.id) : undefined;
    return lesson ? infoOf(lesson) : rung;
  };
  return [...PLANNED_RUNGS.map(own), ...extra.map(infoOf)];
}

/**
 * The lesson number to pass before this one opens, or undefined when it is open. A lesson opens
 * when the nearest earlier lesson that exists is passed and every lesson it needs is passed.
 */
function blockedBy(infos: readonly RungInfo[], index: number, input: LadderInput): number | undefined {
  const exists = (id: string) => input.ladder.includes(id);
  const earlier = infos.slice(0, index).map((rung) => exists(rung.id)).lastIndexOf(true);
  const needs = (input.lessonOf(infos[index].id)?.needs ?? []).map((id) => infos.findIndex((rung) => rung.id === id));
  const candidates = [earlier, ...needs].filter((at) => at >= 0 && !input.isPassed(infos[at].id));
  return candidates.length > 0 ? Math.min(...candidates) + 1 : undefined;
}

export function buildRungs(input: LadderInput): Rung[] {
  const infos = rungInfos(input);
  let nextTaken = false;
  return infos.map((info, index) => {
    const base = { ...info, number: index + 1 };
    if (!input.ladder.includes(info.id)) return { ...base, state: 'later' };
    if (input.isPassed(info.id)) return { ...base, state: 'done' };
    const after = blockedBy(infos, index, input);
    if (after !== undefined) return { ...base, state: 'locked', after };
    const state: RungState = nextTaken ? 'open' : 'next';
    nextTaken = true;
    return { ...base, state };
  });
}

export function countDone(rungs: readonly Rung[]): number {
  return rungs.filter((rung) => rung.state === 'done').length;
}

export function nextRung(rungs: readonly Rung[]): Rung | undefined {
  return rungs.find((rung) => rung.state === 'next');
}

/** The lesson to offer after `lessonId`: the first one after it that is ready and not passed. */
export function lessonAfter(rungs: readonly Rung[], lessonId: string): Rung | undefined {
  const at = rungs.findIndex((rung) => rung.id === lessonId);
  if (at === -1) return undefined;
  return rungs.slice(at + 1).find((rung) => rung.state === 'next' || rung.state === 'open');
}
