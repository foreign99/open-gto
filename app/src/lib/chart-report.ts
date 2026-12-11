import type { TableFormat } from '@schema/preflop.types';

/** The words that fill in the hand and the problem. */
export const REPORT_HAND_BLANK = '(fill in)';
export const REPORT_PROBLEM_BLANK = '(fill in)';

interface ReportBase {
  /** The page address as the visitor sees it, hash included. */
  url: string;
  /** The hand picked on the chart, such as "AKs", or null when none is. */
  hand: string | null;
}

interface PreflopReportBase extends ReportBase {
  format: TableFormat;
  openSizeBb: number;
}

export interface OpeningReport extends PreflopReportBase {
  /** The seat in words, such as "the cutoff". */
  seatPhrase: string;
}

export interface RaiseReport extends PreflopReportBase {
  /** The chart's own title, such as "Big blind facing a raise from the button". */
  title: string;
}

export interface AnySituationReport extends PreflopReportBase {
  /** The heading above the chart, which says where the hand has got to. */
  heading: string;
}

export interface ExploreReport extends ReportBase {
  /** The cards on the board in the suits shown, such as "Q♣ 9♦ 3♥". */
  board: string;
  street: 'Flop' | 'Turn' | 'River';
  /** Who raised before the flop, as the page says it. */
  preflopLine: string;
  /** The moves so far on the board, in words. */
  moves: readonly string[];
  /** The pot in big blinds, or null when no decision is open. */
  potBb: number | null;
}

const TABLE_WORDS: Record<TableFormat, string> = { '6max': 'six players', '9max': 'nine players' };

function endSentence(text: string): string {
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

function compose(chart: string, spot: string, report: ReportBase): string {
  return [
    `Chart: ${chart}`,
    `Spot: ${endSentence(spot)}`,
    `Hand: ${report.hand ?? REPORT_HAND_BLANK}`,
    `What looks wrong: ${REPORT_PROBLEM_BLANK}`,
    `Link: ${report.url}`,
  ].join('\n');
}

function preflopChart(mode: string, report: PreflopReportBase): string {
  return `${mode}, ${TABLE_WORDS[report.format]}, ${report.openSizeBb}bb.`;
}

/** The report for a First to act chart. */
export function reportForOpening(report: OpeningReport): string {
  return compose(preflopChart('First to act', report), `Raise first from ${report.seatPhrase}`, report);
}

/** The report for a Facing a raise chart. */
export function reportForRaise(report: RaiseReport): string {
  return compose(preflopChart('Facing a raise', report), report.title, report);
}

/** The report for an Any situation chart. */
export function reportForAnySituation(report: AnySituationReport): string {
  return compose(preflopChart('Any situation', report), report.heading, report);
}

/** The report for an Explore spot: the board, who raised and the line so far. */
export function reportForExplore(report: ExploreReport): string {
  const pot = report.potBb === null ? '' : ` Pot ${report.potBb.toFixed(1)} big blinds.`;
  const line = report.moves.length > 0 ? report.moves.join(', then ') : 'no moves yet';
  const spot = `${report.street} ${report.board}. ${endSentence(report.preflopLine)} Line so far: ${line}.${pot}`;
  return compose('Explore.', spot, report);
}
