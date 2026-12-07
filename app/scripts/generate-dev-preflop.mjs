import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_CANONICAL_HANDS,
  RANKS,
  SEATS_6MAX,
  SEATS_9MAX,
} from '../../schema/preflop.types.ts';
import { validatePreflopDataset } from '../../schema/validate-preflop.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../src/data/preflop');
fs.mkdirSync(outDir, { recursive: true });

const RANK_VALUE = Object.fromEntries(RANKS.map((r, i) => [r, 12 - i]));

/**
 * Deterministic strength score [0..100] used solely to synthesize
 * believable beginner-study dev placeholder charts before cleared ranges arrive.
 */
function handStrength(hand) {
  const r1 = RANK_VALUE[hand[0]];
  const r2 = RANK_VALUE[hand[1]];
  const isPair = hand.length === 2;
  const isSuited = hand.endsWith('s');

  if (isPair) {
    return 54 + r1 * 3.8;
  }
  const gap = r1 - r2;
  const suitedBonus = isSuited ? 8.5 : 0;
  const connectorBonus = gap === 1 ? 5.5 : gap === 2 ? 2.5 : gap === 3 ? 0.5 : -gap * 0.9;
  const aceWheelBonus = r1 === 12 && r2 <= 3 && isSuited ? 7.5 : 0;
  const broadwayBonus = r1 >= 8 && r2 >= 8 ? 8 : 0;
  return r1 * 3.1 + r2 * 2.2 + suitedBonus + connectorBonus + aceWheelBonus + broadwayBonus;
}

function round5(value) {
  return Math.max(0, Math.min(100, Math.round(value / 5) * 5));
}

function buildOpenHands(cutoff) {
  const hands = {};
  for (const hand of ALL_CANONICAL_HANDS) {
    const score = handStrength(hand);
    let raise = 0;
    if (score >= cutoff + 4) {
      raise = 100;
    } else if (score >= cutoff - 4) {
      raise = round5(((score - (cutoff - 4)) / 8) * 100);
    }
    hands[hand] = { raise, call: 0, fold: 100 - raise };
  }
  return hands;
}

function buildFacingOpenHands(raiseCutoff, callCutoff, callBias) {
  const hands = {};
  for (const hand of ALL_CANONICAL_HANDS) {
    const score = handStrength(hand);
    const isSuited = hand.endsWith('s');
    const isPair = hand.length === 2;
    const bluff3BetZone =
      isSuited && hand.startsWith('A') && RANK_VALUE[hand[1]] <= 3;

    let raise = 0;
    let call = 0;

    if (score >= raiseCutoff + 3) {
      raise = 100;
    } else if (score >= raiseCutoff - 3) {
      const p = round5(((score - (raiseCutoff - 3)) / 6) * 100);
      raise = p;
      call = round5((100 - p) * callBias);
    } else if (bluff3BetZone && score >= callCutoff - 6) {
      raise = 40;
      call = callBias > 0.4 ? 40 : 0;
    } else if (score >= callCutoff + 3) {
      call = callBias > 0.25 ? 100 : isPair ? 60 : 40;
    } else if (score >= callCutoff - 4) {
      call = round5(((score - (callCutoff - 4)) / 7) * 100 * callBias);
    }

    if (raise + call > 100) {
      call = 100 - raise;
    }
    const fold = 100 - raise - call;
    hands[hand] = { raise, call, fold };
  }
  return hands;
}

function buildFacing3BetHands(fourBetCutoff, callCutoff) {
  const hands = {};
  for (const hand of ALL_CANONICAL_HANDS) {
    const score = handStrength(hand);
    const isSuitedBlocker = hand === 'A5s' || hand === 'A4s' || hand === 'KQs';

    let raise = 0;
    let call = 0;

    if (score >= fourBetCutoff + 3) {
      raise = 100;
    } else if (score >= fourBetCutoff - 3) {
      raise = round5(((score - (fourBetCutoff - 3)) / 6) * 100);
      call = 100 - raise;
    } else if (isSuitedBlocker && score >= callCutoff - 6) {
      raise = 35;
      call = 45;
    } else if (score >= callCutoff + 3) {
      call = 100;
    } else if (score >= callCutoff - 3) {
      call = round5(((score - (callCutoff - 3)) / 6) * 100);
    }

    if (raise + call > 100) {
      call = 100 - raise;
    }
    hands[hand] = { raise, call, fold: 100 - raise - call };
  }
  return hands;
}

const OPEN_CUTOFFS_6MAX = {
  UTG: 56,
  HJ: 51,
  CO: 45,
  BTN: 36,
  SB: 37,
};

const OPEN_NOTES = {
  UTG: 'Tight early-position baseline: prioritize big pairs, strong suited broadways, and high-card equity.',
  'UTG+1': 'Very tight 9-max open range: almost identical to UTG with a few extra suited connectors.',
  'UTG+2': 'Still early in a 9-handed ring: stay disciplined and avoid dominated offsuit broadways.',
  LJ: 'First seat that mirrors 6-max UTG: open a solid core of pairs, suited aces, and top broadways.',
  HJ: 'Middle-to-late position: begin widening suited connectors, medium pairs, and suited kings.',
  CO: 'Cutoff pressure spot: open wide with only the Button and blinds left to act.',
  BTN: 'Best seat at the table: open aggressively with position guaranteed postflop.',
  SB: 'Blind-versus-blind battle: raise a wide range to attack the Big Blind, mixing weak offsuit hands.',
};

function generateDataset(format) {
  const seats = format === '6max' ? SEATS_6MAX : SEATS_9MAX;
  const openCutoffs =
    format === '6max'
      ? OPEN_CUTOFFS_6MAX
      : {
          UTG: 63,
          'UTG+1': 61,
          'UTG+2': 58.5,
          LJ: OPEN_CUTOFFS_6MAX.UTG,
          HJ: OPEN_CUTOFFS_6MAX.HJ,
          CO: OPEN_CUTOFFS_6MAX.CO,
          BTN: OPEN_CUTOFFS_6MAX.BTN,
          SB: OPEN_CUTOFFS_6MAX.SB,
        };

  const charts = [];
  const early9Max = new Set(['UTG', 'UTG+1', 'UTG+2']);
  const isReused = (hero, villain) =>
    format === '9max' && !early9Max.has(hero) && (villain === null || !early9Max.has(villain));

  // 1. Open (RFI) charts
  for (const heroSeat of seats) {
    if (heroSeat === 'BB') continue;
    charts.push({
      id: `${format}-${heroSeat.toLowerCase()}-open`,
      format,
      heroSeat,
      villainSeat: null,
      situation: 'open',
      raiseLabel: heroSeat === 'SB' ? 'Open 3bb' : 'Open 2.5bb',
      isReusedApproximation: isReused(heroSeat, null),
      summaryNote: OPEN_NOTES[heroSeat],
      hands: buildOpenHands(openCutoffs[heroSeat]),
    });
  }

  // 2. Facing an open charts
  for (let hIdx = 1; hIdx < seats.length; hIdx++) {
    const heroSeat = seats[hIdx];
    for (let vIdx = 0; vIdx < hIdx; vIdx++) {
      const villainSeat = seats[vIdx];
      const villainOpen = openCutoffs[villainSeat];
      const isBB = heroSeat === 'BB';
      const isSB = heroSeat === 'SB';
      const raiseCutoff = Math.min(82, villainOpen + (isBB ? 17 : isSB ? 14 : 15));
      const callCutoff = isBB
        ? villainOpen - 12
        : isSB
          ? villainOpen + 11
          : villainOpen + 4.5;
      const callBias = isBB ? 1.0 : isSB ? 0.25 : 0.72;

      const summaryNote = isBB
        ? `Defend wide in the Big Blind against ${villainSeat} with good pot odds; polarize 3-bets with premiums and suited wheel aces.`
        : isSB
          ? `Mostly 3-bet or fold from the Small Blind versus ${villainSeat} to avoid playing out of position with the Big Blind behind.`
          : `Play tight and position-aware versus ${villainSeat}: 3-bet top hands for value and mix suited broadways and pairs.`;

      charts.push({
        id: `${format}-${heroSeat.toLowerCase()}-vs-${villainSeat.toLowerCase()}-open`,
        format,
        heroSeat,
        villainSeat,
        situation: 'facing-open',
        raiseLabel: isBB || isSB ? '3-Bet 10bb' : '3-Bet 7.5bb',
        isReusedApproximation: isReused(heroSeat, villainSeat),
        summaryNote,
        hands: buildFacingOpenHands(raiseCutoff, callCutoff, callBias),
      });
    }
  }

  // 3. Facing a 3-bet charts
  for (let hIdx = 0; hIdx < seats.length - 1; hIdx++) {
    const heroSeat = seats[hIdx];
    for (let vIdx = hIdx + 1; vIdx < seats.length; vIdx++) {
      const villainSeat = seats[vIdx];
      const heroOpen = openCutoffs[heroSeat];
      const inPosition = villainSeat === 'SB' || villainSeat === 'BB';
      const fourBetCutoff = Math.min(85, heroOpen + (inPosition ? 18 : 20));
      const callCutoff = heroOpen + (inPosition ? 5 : 9);

      const summaryNote = inPosition
        ? `You have position after the flop against ${villainSeat}'s 3-bet: defend strong suited hands and medium pairs by calling, and 4-bet premiums plus select suited-ace blockers.`
        : `Out of position versus ${villainSeat}'s 3-bet: tighten calls to high-equity hands that realize well, and 4-bet top value hands aggressively.`;

      charts.push({
        id: `${format}-${heroSeat.toLowerCase()}-vs-${villainSeat.toLowerCase()}-3bet`,
        format,
        heroSeat,
        villainSeat,
        situation: 'facing-3bet',
        raiseLabel: '4-Bet 22bb',
        isReusedApproximation: isReused(heroSeat, villainSeat),
        summaryNote,
        hands: buildFacing3BetHands(fourBetCutoff, callCutoff),
      });
    }
  }

  return {
    schemaVersion: 1,
    format,
    stackBb: 100,
    rakeProfile:
      format === '6max'
        ? {
            label: 'Online 6-max cash (5% rake, 3bb cap)',
            percentage: 5,
            capBb: 3,
            environment: 'online',
          }
        : {
            label: 'Live 9-max cash (10% rake, 3bb cap)',
            percentage: 10,
            capBb: 3,
            environment: 'live',
          },
    source: {
      status: 'dev-placeholder',
      label: 'Synthetic dev placeholder charts — replace once preflop range source is cleared',
      clearedDate: null,
    },
    isDevPlaceholder: true,
    charts,
  };
}

for (const format of ['6max', '9max']) {
  const dataset = generateDataset(format);
  const validation = validatePreflopDataset(dataset);
  if (!validation.valid) {
    console.error(`Generated ${format} failed validation:`, validation.errors.slice(0, 5));
    process.exit(1);
  }
  const outPath = path.join(outDir, `${format}.json`);
  fs.writeFileSync(outPath, JSON.stringify(dataset, null, 2));
  console.log(`Wrote ${outPath} (${dataset.charts.length} charts)`);
}
