import type { Seat, TableFormat } from './preflop.types.ts';

/**
 * Types for "Start from the basics" lessons (content/basics/<lessonId>.json).
 * `validate-lesson.ts` checks a parsed file against these; `lesson.schema.json` describes the
 * same shape for editors. The three must change together.
 */

/** Lesson ids are lower case words joined by hyphens, and they are the file and address names. */
export const LESSON_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_LESSON_ID_LENGTH = 40;

export function isLessonIdSyntax(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_LESSON_ID_LENGTH && LESSON_ID_PATTERN.test(value);
}

/** How sure the lesson is of what it says: rules of the game, exact arithmetic, or solver output. */
export const TRUTH_CLASSES = ['rules', 'exact', 'solver'] as const;
export type TruthClass = (typeof TRUTH_CLASSES)[number];

/** Release 1 step kinds. Release 2 adds number, slider-calc, equity-bar, outs-pick, sort-hands. */
export const STEP_KINDS = ['text', 'table-tap', 'table-order', 'grid-find', 'grid-read', 'choice'] as const;
export type StepKind = (typeof STEP_KINDS)[number];

/** Question kinds: every step kind that has a right answer and no animation. */
export const QUESTION_KINDS = ['table-tap', 'grid-find', 'grid-read', 'choice'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

/**
 * The step and question kinds the lesson screen can show today: the kinds with a widget in
 * `app/src/components/lesson/widgets.ts`. A production build refuses lessons that use any other
 * kind (`validate-content.mjs --ready-only`, run by `prebuild`), so nobody meets a step that
 * cannot be played. Add a kind here in the same change that registers its widget; a unit test
 * keeps the two lists equal.
 */
export const READY_STEP_KINDS: readonly StepKind[] = ['text', 'choice', 'table-tap', 'table-order', 'grid-find', 'grid-read'];
export const READY_QUESTION_KINDS: readonly QuestionKind[] = ['choice', 'table-tap', 'grid-find', 'grid-read'];

/**
 * Named functions in `poker-maths.ts` that a `formula` answer may call. Empty until that
 * file exists (release 2, task B1); each new name is added here and in `lesson.schema.json`.
 */
export const KNOWN_FORMULAS: readonly string[] = [];

export type Street = 'preflop' | 'postflop';
export const STREETS: readonly Street[] = ['preflop', 'postflop'];

/** `player` is the table size the player last used. */
export type LessonFormat = TableFormat | 'player';
export const LESSON_FORMATS: readonly LessonFormat[] = ['player', '6max', '9max'];

/**
 * What a lesson table draws besides the seats.
 * - `dealer`: the D marker on the button seat.
 * - `blinds`: the blinds on the small and big blind seats, and the pot on the felt.
 * - `shares`: the share of hands each seat raises, read from the six or nine seat chart.
 * - `legend`: a list under the table with the full name of every seat that is named.
 */
export const TABLE_SHOWS = ['dealer', 'blinds', 'shares', 'legend'] as const;
export type TableShow = (typeof TABLE_SHOWS)[number];

/** A card written as in the spot format: rank then suit, such as "Qs" or "7d". */
export const CARD_PATTERN = /^[AKQJT98765432][shdc]$/;
export const MIN_BOARD_CARDS = 3;
export const MAX_BOARD_CARDS = 5;

/** Some seats, or every seat of the table. */
export type SeatSelection = Seat[] | 'all';

export interface LessonTable {
  format: LessonFormat;
  show?: TableShow[];
  /** Seats still in the hand; every other seat is drawn folded. Default: all seats. */
  inHand?: Seat[];
  /**
   * The seat the player is in. It is marked "You", and the seats before it are drawn folded
   * unless `inHand` says otherwise.
   */
  hero?: Seat;
  /**
   * Seats whose short name (UTG, BTN) is printed before the player answers. Seats left out show
   * "?" and are described by their place compared with the D marker, so `show` must include
   * "dealer". Default "all". On a tap step or question whose answer is a named seat, that seat
   * must not be listed, or the table gives the answer away.
   */
  named?: SeatSelection;
  /** Seats named once the step is answered right. Only on `table-tap` steps. */
  namedOnRight?: SeatSelection;
  /** Community cards drawn on the felt, 3 to 5. On a `table-order` step they appear when Play is pressed. */
  board?: string[];
}

/** Seat rules, computed from the table model so the answer can never disagree with it. */
export const SEAT_RULES = ['firstToAct', 'lastToAct', 'nextButton'] as const;
export type SeatRule = (typeof SEAT_RULES)[number];

export type SeatAnswer =
  | { seat: Seat }
  | { rule: 'firstToAct' | 'lastToAct'; street: Street }
  | { rule: 'nextButton' };

/**
 * `key` is the index of the right option. It is a hand-typed answer, listed for content review.
 * For `playersToAct` the right option is the one whose text is the computed number in digits,
 * at every table size the question is asked at (the validator checks it). The rule assumes
 * everyone before the seat folded.
 */
export type ChoiceAnswer = { key: number } | { rule: 'playersToAct'; seat: Seat };

/**
 * Kinds of hand a `grid-find` can ask for. `pair`, `suited` and `offsuit` come from the hand's
 * name. `mixed` (raised more than 5% and less than 95% of the time, so the cell is drawn part red)
 * and `close` (carrying the close mark) come from the chart of the step's `grid.seat`, so the
 * step must have one. Any hand of the kind is right.
 */
export const HAND_KINDS = ['pair', 'suited', 'offsuit', 'mixed', 'close'] as const;
export type HandKind = (typeof HAND_KINDS)[number];
export const CHART_HAND_KINDS: readonly HandKind[] = ['mixed', 'close'];

/** Either named hands, found one after the other, or any hand of a kind. */
export type GridFindAnswer = { hands: string[] } | { pick: HandKind };

/**
 * The chart drawn on the grid. `player` is the seat the player last used on Learn. A step with
 * no `grid` draws the grid plain, with no colours. `seatSwitch` adds the seat selector.
 */
export interface LessonGrid {
  seat: Seat | 'player';
  seatSwitch?: boolean;
}

/** The hand is drawn at run time from hands the loaded chart is sure about. */
export interface GridReadAnswer {
  chart: 'raiseOrFold';
  seat: Seat;
}

interface StepBase {
  heading: string;
  text: string;
}

/**
 * Places in the app a text step can link to. A lesson names one; the app owns its words and
 * address, so lesson content never carries a URL.
 */
export const LESSON_LINKS = ['about-charts'] as const;
export type LessonLink = (typeof LESSON_LINKS)[number];

export interface TextStep extends StepBase {
  kind: 'text';
  /** At most one of `table` and `grid`. */
  table?: LessonTable;
  grid?: LessonGrid;
  /** A link shown under the text. */
  link?: LessonLink;
}

export interface TableTapStep extends StepBase {
  kind: 'table-tap';
  ask: string;
  table: LessonTable;
  answer: SeatAnswer;
  onRight: string;
}

export interface TableOrderStep extends StepBase {
  kind: 'table-order';
  ask: string;
  table: LessonTable;
  order: Street;
}

export interface GridFindStep extends StepBase {
  kind: 'grid-find';
  ask: string;
  grid?: LessonGrid;
  answer: GridFindAnswer;
  onRight: string;
}

export interface GridReadStep extends StepBase {
  kind: 'grid-read';
  ask: string;
  answer: GridReadAnswer;
  onRight: string;
}

export interface ChoiceStep extends StepBase {
  kind: 'choice';
  ask: string;
  /** A table to look at while choosing. It has no answer of its own. */
  table?: LessonTable;
  options: string[];
  answer: ChoiceAnswer;
  onRight: string;
}

export type LessonStep =
  | TextStep
  | TableTapStep
  | TableOrderStep
  | GridFindStep
  | GridReadStep
  | ChoiceStep;

interface QuestionBase {
  ask: string;
  /** Shown after a wrong answer. */
  why: string;
  /** Table sizes this question can be asked at. Omitted means both. */
  formats?: TableFormat[];
}

export interface TableTapQuestion extends QuestionBase {
  kind: 'table-tap';
  table?: LessonTable;
  answer: SeatAnswer;
}

export interface GridFindQuestion extends QuestionBase {
  kind: 'grid-find';
  grid?: LessonGrid;
  answer: GridFindAnswer;
}

export interface GridReadQuestion extends QuestionBase {
  kind: 'grid-read';
  answer: GridReadAnswer;
}

export interface ChoiceQuestion extends QuestionBase {
  kind: 'choice';
  /** A table to look at while choosing. It has no answer of its own. */
  table?: LessonTable;
  options: string[];
  answer: ChoiceAnswer;
}

export type LessonQuestion =
  | TableTapQuestion
  | GridFindQuestion
  | GridReadQuestion
  | ChoiceQuestion;

export interface Lesson {
  /** Lower case words joined by hyphens. Must equal the file name. */
  id: string;
  title: string;
  /** The one idea, in one line. */
  idea: string;
  minutes: number;
  truth: TruthClass;
  /** Ids of lessons to pass first. Each must come earlier in the ladder. */
  needs: string[];
  steps: LessonStep[];
  questions: { ask: number; pool: LessonQuestion[] };
}

/** `content/basics/index.json`: ladder order and the lessons each screen leans on. */
export interface BasicsIndex {
  lessons: string[];
  /** Screen key (for example `learn`) to the lesson ids that screen depends on, in order. */
  screens: Record<string, string[]>;
}

export const MIN_STEPS = 4;
export const MAX_STEPS = 6;
