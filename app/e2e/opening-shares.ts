import { readFileSync } from 'node:fs';

type Cell = { raise?: number; allin?: number };
type Chart = { heroSeat: string; openSizeBb: number; situation: string; hands: Record<string, Cell> };

const dataset = JSON.parse(readFileSync(new URL('../src/data/preflop/cash-6max-100bb.json', import.meta.url), 'utf8')) as {
  charts: Chart[];
};

const combos = (hand: string) => (hand.length === 2 ? 6 : hand.endsWith('s') ? 4 : 12);

/**
 * Each six-player seat's raise share at 2.5 big blinds as the lesson table prints it ("18%"),
 * worked out here from the shipped chart file: hands weighted by their combinations.
 */
export function sixPlayerOpeningShares(): Map<string, string> {
  const shares = new Map<string, string>();
  for (const chart of dataset.charts.filter((c) => c.situation === 'open' && c.openSizeBb === 2.5)) {
    let raised = 0;
    let total = 0;
    for (const [hand, cell] of Object.entries(chart.hands)) {
      raised += (combos(hand) * ((cell.raise ?? 0) + (cell.allin ?? 0))) / 100;
      total += combos(hand);
    }
    shares.set(chart.heroSeat, `${Math.round((raised / total) * 100)}%`);
  }
  return shares;
}
