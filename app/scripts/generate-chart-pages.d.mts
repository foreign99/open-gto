export function openingChartPath(chart: { format: string; heroSeat: string; openSizeBb: number }): string;
export function vsRaiseChartPath(chart: { heroSeat: string; villainSeat: string; situation: string }): string;
export function computeOpeningTotals(chart: unknown): {
  playedPct: number;
  raisePct: number;
  allinPct: number;
  callPct: number;
  foldPct: number;
  playedCombos: number;
  foldCombos: number;
  pureRaiseHands: number;
  mixedHands: number;
  closeHands: number;
};
export function computeVsRaiseTotals(chart: unknown): {
  playedPct: number;
  allinPct: number;
  raisePct: number;
  callPct: number;
  foldPct: number;
  heroCombos: number;
  heroPctOf1326: number;
  inRangeHands: number;
  closeHands: number;
};
export function generateChartPages(distDir: string, dataDir?: string): string[];
