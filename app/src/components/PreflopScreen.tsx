import type {
  PreflopDataset,
  Seat,
  Situation,
  TableFormat,
} from '@schema/preflop.types';
import { AlertTriangle, Info } from 'lucide-react';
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
import { getPreflopRaiseColor, PreflopMatrix } from './PreflopMatrix';
import { SeatSelector } from './SeatSelector';

const DATASET_LOADERS: Record<TableFormat, () => Promise<PreflopDataset>> = {
  '6max': () => import('../data/preflop/6max.json').then((m) => m.default as PreflopDataset),
  '9max': () => import('../data/preflop/9max.json').then((m) => m.default as PreflopDataset),
};

const SITUATIONS: ReadonlyArray<{ id: Situation; label: string }> = [
  { id: 'open', label: 'Open' },
  { id: 'facing-open', label: 'Facing an open' },
  { id: 'facing-3bet', label: 'Facing a 3-bet' },
];

interface PreflopScreenProps {
  format: TableFormat;
}

export function PreflopScreen({ format }: PreflopScreenProps) {
  const [dataset, setDataset] = useState<PreflopDataset | null>(null);
  const [situation, setSituation] = useState<Situation>('open');
  const [heroSeat, setHeroSeat] = useState<Seat>(format === '6max' ? 'BTN' : 'LJ');
  const [villainSeat, setVillainSeat] = useState<Seat | null>(null);
  const [selectedHand, setSelectedHand] = useState<string | null>(null);
  const [isSimplifiedView, setIsSimplifiedView] = useState<boolean>(() => loadSimplifiedView());

  useEffect(() => {
    let active = true;
    DATASET_LOADERS[format]().then((loaded) => {
      if (active) setDataset(loaded);
    });
    return () => {
      active = false;
    };
  }, [format]);

  const validHeroSeats = useMemo(
    () => getValidHeroSeats(format, situation),
    [format, situation],
  );

  // Keep hero seat valid when format or situation changes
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

  // Keep villain seat valid whenever hero, format, or situation changes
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
  const raiseLabel = activeChart?.raiseLabel ?? 'Raise';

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
    <main className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6">
      {dataset?.isDevPlaceholder && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#D8B470] bg-[#FDF7E8] px-3.5 py-2.5 text-xs text-[#593E0A]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#9A6B12]" aria-hidden="true" />
          <p>
            <strong className="font-semibold">Dev placeholder ranges:</strong> these charts are
            synthetic baselines used to verify the schema and UI while the production preflop range
            source is being cleared. Rake profile target:{' '}
            <span className="font-mono-num">{dataset.rakeProfile.label}</span>.
          </p>
        </div>
      )}

      <div className="grid min-w-0 gap-5 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
        {/* Left column: Seat selector, situation tabs, villain picker, desktop detail card */}
        <div className="flex min-w-0 flex-col gap-4">
          <SeatSelector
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

          <HandDetailSheet
            hand={selectedHand}
            frequencies={
              selectedHand && activeChart ? (activeChart.hands[selectedHand] ?? null) : null
            }
            situation={situation}
            raiseLabel={raiseLabel}
            spotTitle={spotTitle}
            onClose={() => setSelectedHand(null)}
          />
        </div>

        {/* Right column: Summary bar, legend, simplified toggle, and 13x13 matrix */}
        <section aria-label="Preflop range chart" className="flex min-w-0 flex-col gap-3.5">
          {activeChart && summary ? (
            <>
              <div className="rounded-xl border border-[#D4DCD5] bg-white p-3.5 sm:p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h1 className="text-base font-bold text-[#141C18] sm:text-lg">{spotTitle}</h1>
                    <p className="mt-0.5 max-w-[60ch] text-xs leading-relaxed text-[#4A5A51] sm:text-sm">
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

                {/* Share of hands played + stacked action bar */}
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

                  {/* Always-visible text + color legend */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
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
                        <span
                          aria-hidden="true"
                          className="h-3 w-3 rounded-xs bg-[#1B7A47]"
                        />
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

              <PreflopMatrix
                hands={activeChart.hands}
                situation={situation}
                raiseLabel={raiseLabel}
                isSimplifiedView={isSimplifiedView}
                selectedHand={selectedHand}
                onSelectHand={(hand) =>
                  setSelectedHand((prev) => (prev === hand ? null : hand))
                }
              />
            </>
          ) : (
            <div className="rounded-xl border border-[#D4DCD5] bg-white p-6 text-sm text-[#4A5A51]">
              Select a valid seat and opponent to view the preflop range chart.
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
