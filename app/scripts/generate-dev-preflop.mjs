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

for (const oldFile of ['6max.json', '9max.json']) {
  const full = path.join(outDir, oldFile);
  if (fs.existsSync(full)) fs.unlinkSync(full);
}

const RANK_VALUE = Object.fromEntries(RANKS.map((r, i) => [r, 12 - i]));

function handStrength(hand) {
  const r1 = RANK_VALUE[hand[0]];
  const r2 = RANK_VALUE[hand[1]];
  const isPair = hand.length === 2;
  const isSuited = hand.endsWith('s');

  if (isPair) return 54 + r1 * 3.8;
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

function buildOpenHands(cutoff, stackBb) {
  const hands = {};
  for (const hand of ALL_CANONICAL_HANDS) {
    const score = handStrength(hand);
    const isSmallPair = hand.length === 2 && RANK_VALUE[hand[0]] <= 5;
    const isSuitedAce = hand.endsWith('s') && hand[0] === 'A' && RANK_VALUE[hand[1]] <= 6;

    let raise = 0;
    let allin = 0;

    if (stackBb === 20 && (isSmallPair || isSuitedAce) && score >= cutoff - 2 && score <= cutoff + 16) {
      allin = isSmallPair ? 65 : 35;
      raise = 100 - allin;
    } else if (score >= cutoff + 4) {
      raise = 100;
    } else if (score >= cutoff - 4) {
      raise = round5(((score - (cutoff - 4)) / 8) * 100);
    }

    const totalPlay = Math.min(100, raise + allin);
    const fold = 100 - totalPlay;
    hands[hand] = allin > 0 ? { raise, allin, call: 0, fold } : { raise, call: 0, fold };
  }
  return hands;
}

function buildFacingOpenHands(raiseCutoff, callCutoff, callBias, stackBb) {
  const hands = {};
  for (const hand of ALL_CANONICAL_HANDS) {
    const score = handStrength(hand);
    const isSuited = hand.endsWith('s');
    const isPair = hand.length === 2;
    const bluff3BetZone = isSuited && hand.startsWith('A') && RANK_VALUE[hand[1]] <= 3;

    let raise = 0;
    let allin = 0;
    let call = 0;

    if (stackBb === 20) {
      // At 20bb MTT ChipEV, 3-bets polarize between small non-allin value/bluffs and direct 20bb reshoves
      if (score >= raiseCutoff + 8) {
        raise = 60;
        allin = 40;
      } else if (score >= raiseCutoff - 2 && (isPair || hand[0] === 'A')) {
        allin = 100;
      } else if (bluff3BetZone && score >= callCutoff - 4) {
        allin = 50;
        call = 30;
      } else if (score >= callCutoff + 2) {
        call = callBias > 0.3 ? 100 : 50;
      } else if (score >= callCutoff - 4) {
        call = round5(((score - (callCutoff - 4)) / 6) * 100 * callBias);
      }
    } else {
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
    }

    if (raise + allin + call > 100) {
      call = Math.max(0, 100 - raise - allin);
    }
    const fold = 100 - raise - allin - call;
    hands[hand] = allin > 0 ? { raise, allin, call, fold } : { raise, call, fold };
  }
  return hands;
}

function buildFacing3BetHands(fourBetCutoff, callCutoff, stackBb) {
  const hands = {};
  for (const hand of ALL_CANONICAL_HANDS) {
    const score = handStrength(hand);
    const isSuitedBlocker = hand === 'A5s' || hand === 'A4s' || hand === 'KQs';

    let raise = 0;
    let allin = 0;
    let call = 0;

    if (stackBb <= 40) {
      // At 20bb and 40bb MTT, 4-betting is overwhelmingly all-in
      if (score >= fourBetCutoff + 2) {
        allin = 100;
      } else if (score >= fourBetCutoff - 3) {
        allin = round5(((score - (fourBetCutoff - 3)) / 5) * 100);
        call = stackBb === 40 ? 100 - allin : 0;
      } else if (isSuitedBlocker && score >= callCutoff - 6) {
        allin = 40;
        call = stackBb === 40 ? 40 : 0;
      } else if (score >= callCutoff + 3) {
        call = stackBb === 20 ? 60 : 100;
      } else if (score >= callCutoff - 3) {
        call = round5(((score - (callCutoff - 3)) / 6) * (stackBb === 20 ? 50 : 100));
      }
    } else {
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
    }

    if (raise + allin + call > 100) {
      call = Math.max(0, 100 - raise - allin);
    }
    const fold = 100 - raise - allin - call;
    hands[hand] = allin > 0 ? { raise, allin, call, fold } : { raise, call, fold };
  }
  return hands;
}

const BASE_OPEN_CUTOFFS_6MAX = {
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
  SB: 'Blind-versus-blind battle: attack the Big Blind wide, mixing weak offsuit hands.',
};

function generateDataset(gameType, format, stackBb) {
  const seats = format === '6max' ? SEATS_6MAX : SEATS_9MAX;
  // Big Blind Ante + 0% rake widens MTT opens vs raked cash; 20bb tightens slightly vs 40bb
  const anteOffset = gameType === 'mtt' ? (stackBb === 40 ? -3.5 : -1.5) : 0;

  const openCutoffs =
    format === '6max'
      ? Object.fromEntries(
          Object.entries(BASE_OPEN_CUTOFFS_6MAX).map(([k, v]) => [k, v + anteOffset]),
        )
      : {
          UTG: 63 + anteOffset,
          'UTG+1': 61 + anteOffset,
          'UTG+2': 58.5 + anteOffset,
          LJ: BASE_OPEN_CUTOFFS_6MAX.UTG + anteOffset,
          HJ: BASE_OPEN_CUTOFFS_6MAX.HJ + anteOffset,
          CO: BASE_OPEN_CUTOFFS_6MAX.CO + anteOffset,
          BTN: BASE_OPEN_CUTOFFS_6MAX.BTN + anteOffset,
          SB: BASE_OPEN_CUTOFFS_6MAX.SB + anteOffset,
        };

  const charts = [];
  const early9Max = new Set(['UTG', 'UTG+1', 'UTG+2']);
  const isReused = (hero, villain) =>
    format === '9max' && !early9Max.has(hero) && (villain === null || !early9Max.has(villain));

  const isCash6Max = gameType === 'cash' && format === '6max';
  // Table raise sizes to emit per seat. The release dataset has three; the default (2.5) comes
  // first so code that takes the first matching chart shows the default size.
  const openSizes = isCash6Max ? [2.5, 2, 3] : [gameType === 'mtt' ? 2 : 2.5];
  // Size of the opening raise that the facing-open and facing-3bet charts assume.
  const facedOpenSizeBb = gameType === 'mtt' ? 2 : 2.5;
  // A bigger raise needs a stronger hand: shift every cutoff by this much per big blind.
  const CUTOFF_SHIFT_PER_BB = 6;

  for (const heroSeat of seats) {
    if (heroSeat === 'BB') continue;
    const noteSuffix =
      gameType === 'mtt' && stackBb === 20
        ? ' At 20bb with a Big Blind Ante, mix direct open-shoves with small pairs and suited aces.'
        : gameType === 'mtt'
          ? ' Zero rake plus the Big Blind Ante widens opens compared to cash games.'
          : '';

    for (const openSizeBb of openSizes) {
      const raiseTo = heroSeat === 'SB' ? openSizeBb + 0.5 : openSizeBb;
      const raiseLabel = isCash6Max
        ? `Raise to ${raiseTo}bb`
        : heroSeat === 'SB'
          ? gameType === 'mtt'
            ? 'Raise 2.5bb'
            : 'Open 3bb'
          : gameType === 'mtt'
            ? 'Min-raise 2bb'
            : 'Open 2.5bb';
      const idSuffix = isCash6Max ? `-${openSizeBb}` : '';
      const cutoff = openCutoffs[heroSeat] + (openSizeBb - 2.5) * CUTOFF_SHIFT_PER_BB;

      charts.push({
        id: `${gameType}-${stackBb}bb-${format}-${heroSeat.toLowerCase()}-open${idSuffix}`,
        format,
        heroSeat,
        villainSeat: null,
        situation: 'open',
        openSizeBb,
        raiseLabel,
        ...(stackBb === 20 ? { allinLabel: 'Shove 20bb' } : {}),
        isReusedApproximation: isReused(heroSeat, null),
        summaryNote: `${OPEN_NOTES[heroSeat]}${noteSuffix}`,
        hands: buildOpenHands(cutoff, stackBb),
      });
    }
  }

  for (let hIdx = 1; hIdx < seats.length; hIdx++) {
    const heroSeat = seats[hIdx];
    for (let vIdx = 0; vIdx < hIdx; vIdx++) {
      const villainSeat = seats[vIdx];
      const villainOpen = openCutoffs[villainSeat];
      const isBB = heroSeat === 'BB';
      const isSB = heroSeat === 'SB';
      const raiseCutoff = Math.min(82, villainOpen + (isBB ? 17 : isSB ? 14 : 15));
      const callCutoff = isBB
        ? villainOpen - (gameType === 'mtt' ? 16 : 12)
        : isSB
          ? villainOpen + 10
          : villainOpen + (gameType === 'mtt' ? 2.5 : 4.5);
      const callBias = isBB ? 1.0 : isSB ? 0.25 : gameType === 'mtt' ? 0.85 : 0.72;

      const summaryNote = isBB
        ? gameType === 'mtt'
          ? `Defend very wide in the Big Blind against ${villainSeat} with 0% rake and a Big Blind Ante in the pot.${stackBb === 20 ? ' Reshove medium pairs and suited aces directly at 20bb.' : ''}`
          : `Defend wide in the Big Blind against ${villainSeat} with good pot odds; polarize 3-bets with premiums and suited wheel aces.`
        : isSB
          ? `Mostly 3-bet${stackBb === 20 ? ', reshove,' : ''} or fold from the Small Blind versus ${villainSeat} to avoid playing out of position with the Big Blind behind.`
          : `Play disciplined and position-aware versus ${villainSeat}: 3-bet top hands for value${stackBb === 20 ? ' or jam 20bb with pocket pairs and strong aces' : ' and mix suited broadways and pairs'}.`;

      charts.push({
        id: `${gameType}-${stackBb}bb-${format}-${heroSeat.toLowerCase()}-vs-${villainSeat.toLowerCase()}-open`,
        format,
        heroSeat,
        villainSeat,
        situation: 'facing-open',
        openSizeBb: facedOpenSizeBb,
        raiseLabel:
          gameType === 'mtt'
            ? isBB || isSB
              ? '3-Bet 7bb'
              : '3-Bet 6bb'
            : isBB || isSB
              ? '3-Bet 10bb'
              : '3-Bet 7.5bb',
        ...(stackBb === 20 ? { allinLabel: 'Reshove 20bb' } : {}),
        isReusedApproximation: isReused(heroSeat, villainSeat),
        summaryNote,
        hands: buildFacingOpenHands(raiseCutoff, callCutoff, callBias, stackBb),
      });
    }
  }

  for (let hIdx = 0; hIdx < seats.length - 1; hIdx++) {
    const heroSeat = seats[hIdx];
    for (let vIdx = hIdx + 1; vIdx < seats.length; vIdx++) {
      const villainSeat = seats[vIdx];
      const heroOpen = openCutoffs[heroSeat];
      const inPosition = villainSeat === 'SB' || villainSeat === 'BB';
      const fourBetCutoff = Math.min(85, heroOpen + (inPosition ? 17 : 19));
      const callCutoff = heroOpen + (inPosition ? 4 : 8);

      const summaryNote =
        gameType === 'mtt'
          ? `At ${stackBb}bb ChipEV against ${villainSeat}'s 3-bet, 4-betting commits your stack, so jam premiums and ace-high blockers, and call playable suited hands ${inPosition ? 'in position' : 'selectively out of position'}.`
          : inPosition
            ? `You have position after the flop against ${villainSeat}'s 3-bet: defend strong suited hands and medium pairs by calling, and 4-bet premiums plus select suited-ace blockers.`
            : `Out of position versus ${villainSeat}'s 3-bet: tighten calls to high-equity hands that realize well, and 4-bet top value hands aggressively.`;

      charts.push({
        id: `${gameType}-${stackBb}bb-${format}-${heroSeat.toLowerCase()}-vs-${villainSeat.toLowerCase()}-3bet`,
        format,
        heroSeat,
        villainSeat,
        situation: 'facing-3bet',
        openSizeBb: facedOpenSizeBb,
        raiseLabel: gameType === 'mtt' ? '4-Bet' : '4-Bet 22bb',
        ...(gameType === 'mtt' ? { allinLabel: `4-Bet Jam ${stackBb}bb` } : {}),
        isReusedApproximation: isReused(heroSeat, villainSeat),
        summaryNote,
        hands: buildFacing3BetHands(fourBetCutoff, callCutoff, stackBb),
      });
    }
  }

  return {
    schemaVersion: 3,
    gameType,
    format,
    stackBb,
    anteBb: gameType === 'mtt' ? 1 : 0,
    rakeProfile:
      gameType === 'mtt'
        ? {
            label: `MTT ChipEV ${stackBb}bb (0% rake, 1bb Big Blind Ante)`,
            percentage: 0,
            capBb: 0,
            environment: 'mtt-chipev',
          }
        : format === '6max'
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
      label: 'Synthetic placeholder charts, to be replaced by solved charts',
    },
    isDevPlaceholder: true,
    charts,
  };
}

const TARGETS = [
  ['cash', '6max', 100],
  ['cash', '9max', 100],
  ['mtt', '6max', 40],
  ['mtt', '9max', 40],
  ['mtt', '6max', 20],
  ['mtt', '9max', 20],
];

for (const [gameType, format, stackBb] of TARGETS) {
  const dataset = generateDataset(gameType, format, stackBb);
  const validation = validatePreflopDataset(dataset);
  if (!validation.valid) {
    console.error(`Generated ${gameType}-${format}-${stackBb}bb failed:`, validation.errors.slice(0, 5));
    process.exit(1);
  }
  const fileName = `${gameType}-${format}-${stackBb}bb.json`;
  const outPath = path.join(outDir, fileName);
  fs.writeFileSync(outPath, JSON.stringify(dataset, null, 2));
  console.log(`Wrote ${fileName} (${dataset.charts.length} charts)`);
}
