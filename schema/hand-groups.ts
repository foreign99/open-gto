import { decodeCombo } from './postflop-chunk.ts';

export type HandGroupId =
  | 'strong-made'
  | 'two-pair'
  | 'overpair'
  | 'top-pair'
  | 'mid-weak-pair'
  | 'draws'
  | 'air';

export interface HandGroupDefinition {
  id: HandGroupId;
  label: string;
  hint: string;
}

export const HAND_GROUPS: readonly HandGroupDefinition[] = [
  { id: 'strong-made', label: 'Sets & better', hint: 'Trips, sets, straights, flushes, full houses' },
  { id: 'two-pair', label: 'Two pair', hint: 'Both hole cards pair the board' },
  { id: 'overpair', label: 'Overpairs', hint: 'Pocket pair higher than the top board card' },
  { id: 'top-pair', label: 'Top pair', hint: 'Pairs the highest card on the board' },
  { id: 'mid-weak-pair', label: 'Middle & weak pair', hint: 'Second/bottom pair or underpairs' },
  { id: 'draws', label: 'Flush & straight draws', hint: 'Unpaired hands with 4 to a flush or 8-out/gutshot straight draw' },
  { id: 'air', label: 'High card / air', hint: 'No pair and no strong draw' },
];

function hasFiveCardStraight(rankMask: number): boolean {
  if ((rankMask & 0b1_0000_0000_1111) === 0b1_0000_0000_1111) return true;
  for (let start = 0; start <= 8; start++) {
    const window = 0b11111 << start;
    if ((rankMask & window) === window) return true;
  }
  return false;
}

function hasFourCardStraightDraw(rankMask: number): boolean {
  // Check any 5-rank window containing at least 4 distinct ranks (OESD or gutshot)
  const windows = [0b1_0000_0000_1111];
  for (let start = 0; start <= 8; start++) {
    windows.push(0b11111 << start);
  }
  for (const w of windows) {
    let bits = rankMask & w;
    let count = 0;
    while (bits) {
      bits &= bits - 1;
      count++;
    }
    if (count === 4) return true;
  }
  return false;
}

export function classifyComboHandGroup(packedCombo: number, board: readonly number[]): HandGroupId {
  const [c1, c2] = decodeCombo(packedCombo);
  const rankCounts = new Int8Array(13);
  const boardRankCounts = new Int8Array(13);
  const suitCounts = new Int8Array(4);
  const holeSuitCounts = new Int8Array(4);

  let rankMask = 0;
  let boardTopRank = -1;

  for (const card of board) {
    const r = card >> 2;
    const s = card & 3;
    boardRankCounts[r]++;
    rankCounts[r]++;
    suitCounts[s]++;
    rankMask |= 1 << r;
    if (r > boardTopRank) boardTopRank = r;
  }

  for (const card of [c1, c2]) {
    const r = card >> 2;
    const s = card & 3;
    rankCounts[r]++;
    suitCounts[s]++;
    holeSuitCounts[s]++;
    rankMask |= 1 << r;
  }

  // 1. Flush, Straight, Full house, Quads, Trips/Set
  let hasFlush = false;
  let hasFlushDraw = false;
  for (let s = 0; s < 4; s++) {
    if (suitCounts[s] >= 5 && holeSuitCounts[s] >= 1) hasFlush = true;
    if (suitCounts[s] === 4 && holeSuitCounts[s] >= 1 && board.length < 5) hasFlushDraw = true;
  }

  if (hasFlush || hasFiveCardStraight(rankMask)) {
    return 'strong-made';
  }

  const r1 = c1 >> 2;
  const r2 = c2 >> 2;
  const isPocketPair = r1 === r2;

  let maxCount = 0;
  let pairCount = 0;
  let holeInvolvedInTripsOrBetter = false;
  for (let r = 0; r < 13; r++) {
    if (rankCounts[r] > maxCount) maxCount = rankCounts[r];
    if (rankCounts[r] >= 2) pairCount++;
    if (rankCounts[r] >= 3 && (r === r1 || r === r2)) {
      holeInvolvedInTripsOrBetter = true;
    }
  }

  if (holeInvolvedInTripsOrBetter || maxCount >= 4) {
    return 'strong-made';
  }

  const holeMatchesBoard1 = boardRankCounts[r1] > 0;
  const holeMatchesBoard2 = boardRankCounts[r2] > 0;

  if (!isPocketPair && holeMatchesBoard1 && holeMatchesBoard2) {
    return 'two-pair';
  }
  if (isPocketPair && pairCount >= 2 && boardRankCounts[r1] === 0) {
    // Pocket pair on a paired board
    return r1 > boardTopRank ? 'overpair' : 'mid-weak-pair';
  }

  if (isPocketPair) {
    return r1 > boardTopRank ? 'overpair' : 'mid-weak-pair';
  }

  if (holeMatchesBoard1 || holeMatchesBoard2) {
    const pairedRank = holeMatchesBoard1 ? r1 : r2;
    return pairedRank === boardTopRank ? 'top-pair' : 'mid-weak-pair';
  }

  if (board.length < 5 && (hasFlushDraw || hasFourCardStraightDraw(rankMask))) {
    return 'draws';
  }

  return 'air';
}
