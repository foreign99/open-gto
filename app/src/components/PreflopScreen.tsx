import type {
  GameType,
  PreflopDataset,
  Seat,
  Situation,
  StackDepthBb,
  TableFormat,
} from '@schema/preflop.types';
import { AlertTriangle, Info, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  computeRangeSummary,
  findChart,
  getSeatDisplayLabel,
  getValidHeroSeats,
  getValidVillainSeats,
  mapSeatAcrossFormats,
} from '../lib/preflop';
import { loadSimplifiedView, saveSimplifiedView } from '../lib/storage';
import { HandDetailSheet } from './HandDetailSheet';
import {
  getPreflopAllinColor,
  getPreflopRaiseColor,
  PreflopMatrix,
} from './PreflopMatrix';
import { SeatSelector } from './SeatSelector';

type DatasetKey =
  | 'cash-6max-100'
  | 'cash-9max-100'
  | 'mtt-6max-40'
  | 'mtt-9max-40'
  | 'mtt-6max-20'
  | 'mtt-9max-20';

const DATASET_LOADERS: Record<DatasetKey, () => Promise<PreflopDataset>> = {
  'cash-6max-100': () =>
    import('../data/preflop/cash-6max-100bb.json').then((m) => m.default as PreflopDataset),
  'cash-9max-100': () =>
    import('../data/preflop/cash-9max-100bb.json').then((m) => m.default as PreflopDataset),
  'mtt-6max-40': () =>
    import('../data/preflop/mtt-6max-40bb.json').then((m) => m.default as PreflopDataset),
  'mtt-9max-40': () =>
    import('../data/preflop/mtt-9max-40bb.json').then((m) => m.default as PreflopDataset),
  'mtt-6max-20': () =>
    import('../data/preflop/mtt-6max-20bb.json').then((m) => m.default as PreflopDataset),
  'mtt-9max-20': () =>
    import('../data/preflop/mtt-9max-20bb.json').then((m) => m.default as PreflopDataset),
};

function resolveDatasetKey(
  gameType: GameType,
  format: TableFormat,
  mttStackBb: StackDepthBb,
): DatasetKey {
  if (gameType === 'cash') {
    return format === '6max' ? 'cash-6max-100' : 'cash-9max-100';
  }
  const stack = mttStackBb === 20 ? 20 : 40;
  return `mtt-${format}-${stack}` as DatasetKey;
}

const SITUATIONS: ReadonlyArray<{ id: Situation; label: string }> = [
  { id: 'open', label: 'Open' },
  { id: 'facing-open', label: 'Facing an open' },
  { id: 'facing-3bet', label: 'Facing a 3-bet' },
];

interface PreflopScreenProps {
  gameType: GameType;
  format: TableFormat;
  mttStackBb: StackDepthBb;
}

export function PreflopScreen({ gameType, format, mttStackBb }: PreflopScreenProps) {
  const stackBb: StackDepthBb = gameType === 'cash' ? 100 : mttStackBb === 20 ? 20 : 40;
  const datasetKey = resolveDatasetKey(gameType, format, stackBb);

  const [dataset, setDataset] = useState<PreflopDataset | null>(null);
  const [situation, setSituation] = useState<Situation>('open');
  const [heroSeat, setHeroSeat] = useState<Seat>(format === '6max' ? 'BTN' : 'LJ');
  const [villainSeat, setVillainSeat] = useState<Seat | null>(null);
  const [selectedHand, setSelectedHand] = useState<string | null>(null);
  const [isSimplifiedView, setIsSimplifiedView] = useState<boolean>(() => loadSimplifiedView());

  useEffect(() => {
    let active = true;
    DATASET_LOADERS[datasetKey]().then((loaded) => {
      if (active) setDataset(loaded);
    });
    return () => {
      active = false;
    };
  }, [datasetKey]);

  const validHeroSeats = useMemo(
    () => getValidHeroSeats(format, situation),
    [format, situation],
  );

  useEffect(() => {
    setHeroSeat((current) => {
      const mapped = mapSeatAcrossFormats(current, format);
      if (validHeroSeats.includes(mapped)) return mapped;
      return validHeroSeats[0];
    });
  }, [format, validHeroSeats]);

  const validVillains = useMemo(
    () => getValidVillainSeats(format, heroSeat, situation),
    [format, heroSeat, situation],
  );

  useEffect(() => {
    if (situation === 'open') {
      setVillainSeat(null);
      return;
    }
    setVillainSeat((current) => {
      if (current && validVillains.includes(current)) return current;
      return validVillains[0] ?? null;
    });
  }, [situation, validVillains]);

  const activeChart = useMemo(
    () => (dataset ? findChart(dataset, heroSeat, situation, villainSeat) : undefined),
    [dataset, heroSeat, situation, villainSeat],
  );

  const summary = useMemo(
    () => (activeChart ? computeRangeSummary(activeChart) : null),
    [activeChart],
  );

  const toggleSimplifiedView = () => {
    setIsSimplifiedView((prev) => {
      const next = !prev;
      saveSimplifiedView(next);
      return next;
    });
  };

  const raisePalette = getPreflopRaiseColor(situation);
  const allinPalette = getPreflopAllinColor();
  const raiseLabel = activeChart?.raiseLabel ?? 'Raise';
  const allinLabel = activeChart?.allinLabel;
  const hasAllin = Boolean(allinLabel) || (summary !== null && summary.allinPct > 0);

  const spotTitle = useMemo(() => {
    const heroText = getSeatDisplayLabel(heroSeat, format);
    if (situation === 'open') return `${heroText} — First to act (Open)`;
    if (situation === 'facing-open' && villainSeat) {
      return `${heroText} vs ${villainSeat} open`;
    }
    if (situation === 'facing-3bet' && villainSeat) {
      return `${heroText} facing ${villainSeat} 3-bet`;
    }
    return heroText;
  }, [format, heroSeat, situation, villainSeat]);

  return (
    <main className="w-full px-3 py-4 sm:px-5 lg:px-6 xl:px-8">
      <div className="mb-4 flex flex-col gap-2">
        {dataset?.isDevPlaceholder && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-[#D8B470] bg-[#FDF7E8] px-3.5 py-2 text-xs text-[#593E0A]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#9A6B12]" aria-hidden="true" />
            <p>
              <strong className="font-semibold">Dev placeholder ranges:</strong> synthetic baselines
              while the production preflop range source is being cleared. Profile:{' '}
              <span className="font-mono-num">{dataset.rakeProfile.label}</span>.
            </p>
          </div>
        )}

        {gameType === 'mtt' && (
          <div
            role="note"
            className="flex items-start gap-2.5 rounded-xl border border-[#8DA8CE]/70 bg-[#EBF1FA] px-3.5 py-2 text-xs text-[#24416B]"
          >
            <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-[#24416B]" aria-hidden="true" />
            <p>
              <strong className="font-semibold">ChipEV tournament baseline ({stackBb}bb, 1bb BBA, 0% rake):</strong>{' '}
              covers early and mid-stage MTT play. Does not model ICM bubble or final-table payout
              pressure.
            </p>
          </div>
        )}
      </div>

      {/* Full-width responsive workbench: 1-col mobile, 2-col lg, 3-col xl */}
      <div className="grid min-w-0 gap-5 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start xl:grid-cols-[340px_minmax(0,1fr)_320px]">
        {/* Left Rail: Seat selector + Situation + Villain picker */}
        <div className="flex min-w-0 flex-col gap-4">
          <SeatSelector
            gameType={gameType}
            stackBb={stackBb}
            format={format}
            heroSeat={heroSeat}
            villainSeat={villainSeat}
            situation={situation}
            validHeroSeats={validHeroSeats}
            onSelectHero={(seat) => {
              setHeroSeat(seat);
              setSelectedHand(null);
            }}
          />

          <section
            aria-label="Situation and opponent"
            className="rounded-xl border border-[#D4DCD5] bg-white p-3.5 sm:p-4"
          >
            <h2 className="mb-2 text-xs font-semibold text-[#4A5A51]">Situation</h2>
            <div
              role="tablist"
              aria-label="Preflop situation"
              className="grid grid-cols-3 gap-1 rounded-lg border border-[#D4DCD5] bg-[#F3F5F2] p-1"
            >
              {SITUATIONS.map((tab) => {
                const isActive = situation === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setSituation(tab.id);
                      setSelectedHand(null);
                    }}
                    className={`focus-ring rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#174B38] text-white shadow-2xs'
                        : 'text-[#4A5A51] hover:text-[#141C18]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {situation !== 'open' && validVillains.length > 0 && (
              <div className="mt-3.5">
                <h3 className="mb-1.5 text-xs font-semibold text-[#4A5A51]">
                  {situation === 'facing-open' ? 'Who opened?' : 'Who 3-bet you?'}
                </h3>
                <div
                  role="radiogroup"
                  aria-label={situation === 'facing-open' ? 'Opener seat' : '3-bettor seat'}
                  className="flex flex-wrap gap-1.5"
                >
                  {validVillains.map((vSeat) => {
                    const isSelected = villainSeat === vSeat;
                    return (
                      <button
                        key={vSeat}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setVillainSeat(vSeat);
                          setSelectedHand(null);
                        }}
                        className={`focus-ring rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          isSelected
                            ? 'border-[#C43E1A] bg-[#C43E1A] text-white'
                            : 'border-[#D4DCD5] bg-[#F3F5F2] text-[#141C18] hover:border-[#C43E1A]/60'
                        }`}
                      >
                        {vSeat}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Center Canvas: Summary bar + 13x13 Matrix */}
        <section aria-label="Preflop range chart" className="flex min-w-0 flex-col gap-3.5">
          {activeChart && summary ? (
            <>
              <div className="rounded-xl border border-[#D4DCD5] bg-white p-3.5 sm:p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h1 className="text-base font-bold text-[#141C18] sm:text-lg">{spotTitle}</h1>
                    <p className="mt-0.5 max-w-[68ch] text-xs leading-relaxed text-[#4A5A51] sm:text-sm">
                      {activeChart.summaryNote}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isSimplifiedView}
                    onClick={toggleSimplifiedView}
                    className="focus-ring inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#D4DCD5] bg-[#F3F5F2] px-3 py-1.5 text-xs font-semibold text-[#141C18] hover:border-[#174B38]"
                  >
                    <span>Simplified View</span>
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                        isSimplifiedView ? 'bg-[#174B38]' : 'bg-[#B5C0B9]'
                      }`}
                    >
                      <span
                        className={`h-3 w-3 rounded-full bg-white transition-transform ${
                          isSimplifiedView ? 'translate-x-3' : 'translate-x-0'
                        }`}
                      />
                    </span>
                  </button>
                </div>

                <div className="mt-3.5">
                  <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#141C18]">
                      Hands played:{' '}
                      <span className="font-mono-num">{summary.playedPct.toFixed(1)}%</span>
                      <span className="ml-1.5 font-normal text-[#4A5A51]">
                        ({Math.round(summary.playedCombos)} of 1,326 combos)
                      </span>
                    </span>
                    {isSimplifiedView && (
                      <span className="text-[11px] text-[#4A5A51]">
                        Dot = mixed hand (tap cell for split)
                      </span>
                    )}
                  </div>

                  <div
                    aria-hidden="true"
                    className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#E3E8E5]"
                  >
                    {summary.allinPct > 0 && (
                      <div
                        style={{
                          width: `${summary.allinPct}%`,
                          backgroundColor: allinPalette.bg,
                        }}
                      />
                    )}
                    {summary.raisePct > 0 && (
                      <div
                        style={{
                          width: `${summary.raisePct}%`,
                          backgroundColor: raisePalette.bg,
                        }}
                      />
                    )}
                    {summary.callPct > 0 && (
                      <div
                        style={{
                          width: `${summary.callPct}%`,
                          backgroundColor: '#1B7A47',
                        }}
                      />
                    )}
                    {summary.foldPct > 0 && (
                      <div
                        style={{
                          width: `${summary.foldPct}%`,
                          backgroundColor: '#C9D3CE',
                        }}
                      />
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                    {hasAllin && (
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#141C18]">
                        <span
                          aria-hidden="true"
                          className="h-3 w-3 rounded-xs"
                          style={{ backgroundColor: allinPalette.bg }}
                        />
                        <span>{allinLabel ?? 'All-In'}</span>
                        <span className="font-mono-num text-[#4A5A51]">
                          {summary.allinPct.toFixed(1)}%
                        </span>
                      </span>
                    )}

                    <span className="inline-flex items-center gap-1.5 font-medium text-[#141C18]">
                      <span
                        aria-hidden="true"
                        className="h-3 w-3 rounded-xs"
                        style={{ backgroundColor: raisePalette.bg }}
                      />
                      <span>{raiseLabel}</span>
                      <span className="font-mono-num text-[#4A5A51]">
                        {summary.raisePct.toFixed(1)}%
                      </span>
                    </span>

                    {situation !== 'open' && (
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#141C18]">
                        <span aria-hidden="true" className="h-3 w-3 rounded-xs bg-[#1B7A47]" />
                        <span>Call</span>
                        <span className="font-mono-num text-[#4A5A51]">
                          {summary.callPct.toFixed(1)}%
                        </span>
                      </span>
                    )}

                    <span className="inline-flex items-center gap-1.5 font-medium text-[#141C18]">
                      <span
                        aria-hidden="true"
                        className="h-3 w-3 rounded-xs border border-[#BAC6BF] bg-[#E3E8E5]"
                      />
                      <span>Fold</span>
                      <span className="font-mono-num text-[#4A5A51]">
                        {summary.foldPct.toFixed(1)}%
                      </span>
                    </span>
                  </div>
                </div>

                {activeChart.isReusedApproximation && (
                  <p className="mt-3 flex items-center gap-1.5 border-t border-[#EAEFEA] pt-2.5 text-[11px] text-[#4A5A51]">
                    <Info className="h-3.5 w-3.5 shrink-0 text-[#174B38]" aria-hidden="true" />
                    <span>
                      9-max approximation reused from 6-max (early-seat folds slightly shift card
                      removal).
                    </span>
                  </p>
                )}
              </div>

              <div className="mx-auto w-full max-w-[700px]">
                <PreflopMatrix
                  hands={activeChart.hands}
                  situation={situation}
                  raiseLabel={raiseLabel}
                  allinLabel={allinLabel}
                  isSimplifiedView={isSimplifiedView}
                  selectedHand={selectedHand}
                  onSelectHand={(hand) =>
                    setSelectedHand((prev) => (prev === hand ? null : hand))
                  }
                />
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-[#D4DCD5] bg-white p-6 text-sm text-[#4A5A51]">
              Loading {gameType === 'mtt' ? `MTT ${stackBb}bb` : '100bb Cash'} {format} charts…
            </div>
          )}
        </section>

        {/* Right Rail: Hand Detail Inspector + Game Context */}
        <div className="flex min-w-0 flex-col gap-4">
          <HandDetailSheet
            hand={selectedHand}
            frequencies={
              selectedHand && activeChart ? (activeChart.hands[selectedHand] ?? null) : null
            }
            situation={situation}
            raiseLabel={raiseLabel}
            allinLabel={allinLabel}
            spotTitle={spotTitle}
            onClose={() => setSelectedHand(null)}
          />

          {dataset && (
            <aside
              aria-label="Game rules and assumptions"
              className="hidden rounded-xl border border-[#D4DCD5] bg-white p-4 text-xs text-[#4A5A51] xl:block"
            >
              <h2 className="text-sm font-bold text-[#141C18]">Spot assumptions</h2>
              <dl className="mt-2.5 space-y-2">
                <div className="flex justify-between gap-2">
                  <dt>Format</dt>
                  <dd className="font-mono-num font-semibold text-[#141C18]">
                    {format === '6max' ? '6-Max' : '9-Max'} {gameType === 'cash' ? 'Cash' : 'MTT'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Effective stack</dt>
                  <dd className="font-mono-num font-semibold text-[#141C18]">{dataset.stackBb}bb</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Ante</dt>
                  <dd className="font-mono-num font-semibold text-[#141C18]">
                    {dataset.anteBb > 0 ? `${dataset.anteBb}bb BBA` : 'None'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Rake</dt>
                  <dd className="font-mono-num font-semibold text-[#141C18]">
                    {dataset.rakeProfile.percentage === 0
                      ? '0% (tournament)'
                      : `${dataset.rakeProfile.percentage}% (${dataset.rakeProfile.capBb}bb cap)`}
                  </dd>
                </div>
              </dl>
            </aside>
          )}
        </div>
      </div>
    </main>
  );
}
