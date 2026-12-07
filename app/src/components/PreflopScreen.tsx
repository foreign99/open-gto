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
  getHandTypeDescription,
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
  { id: 'facing-open', label: 'Facing open' },
  { id: 'facing-3bet', label: 'Facing 3-bet' },
];

const ALL_SITUATIONS: readonly Situation[] = ['open', 'facing-open', 'facing-3bet'];

interface PreflopScreenProps {
  gameType: GameType;
  format: TableFormat;
  mttStackBb: StackDepthBb;
  /** Situations the user can pick between. The picker is hidden when fewer than two are given. */
  situations?: readonly Situation[];
}

export function PreflopScreen({
  gameType,
  format,
  mttStackBb,
  situations = ALL_SITUATIONS,
}: PreflopScreenProps) {
  const visibleSituations = SITUATIONS.filter((tab) => situations.includes(tab.id));
  const stackBb: StackDepthBb = gameType === 'cash' ? 100 : mttStackBb === 20 ? 20 : 40;
  const datasetKey = resolveDatasetKey(gameType, format, stackBb);

  const [dataset, setDataset] = useState<PreflopDataset | null>(null);
  const [situation, setSituation] = useState<Situation>('open');
  const [heroSeat, setHeroSeat] = useState<Seat>(format === '6max' ? 'BTN' : 'LJ');
  const [villainSeat, setVillainSeat] = useState<Seat | null>(null);
  const [selectedHand, setSelectedHand] = useState<string | null>(null);
  const [hoveredHand, setHoveredHand] = useState<string | null>(null);
  const [isSimplifiedView, setIsSimplifiedView] = useState<boolean>(() => loadSimplifiedView());
  const [showGuides, setShowGuides] = useState<boolean>(true);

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
    if (situation === 'open') return `${heroText} — Open`;
    if (situation === 'facing-open' && villainSeat) {
      return `${heroText} vs ${villainSeat} open`;
    }
    if (situation === 'facing-3bet' && villainSeat) {
      return `${heroText} vs ${villainSeat} 3-bet`;
    }
    return heroText;
  }, [format, heroSeat, situation, villainSeat]);

  const previewHand = hoveredHand ?? selectedHand;
  const previewFreq =
    previewHand && activeChart ? (activeChart.hands[previewHand] ?? null) : null;

  return (
    <main className="w-full px-3 py-3 sm:px-5 lg:px-6 xl:px-8">
      {/* Compact notices row (single line on desktop) */}
      {(dataset?.isDevPlaceholder || gameType === 'mtt') && (
        <div className="mb-3 flex flex-wrap gap-2">
          {dataset?.isDevPlaceholder && (
            <div
              role="status"
              className="flex flex-1 min-w-[260px] items-center gap-2 rounded-lg border border-[#F4A261]/70 bg-[#FFF8F1] px-3 py-1.5 text-xs text-[#7C3A0B]"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#D8573B]" aria-hidden="true" />
              <span>
                <strong className="font-semibold">Dev placeholder ranges:</strong> synthetic
                baselines while final range source is cleared ({dataset.rakeProfile.label}).
              </span>
            </div>
          )}

          {gameType === 'mtt' && (
            <div
              role="note"
              className="flex flex-1 min-w-[260px] items-center gap-2 rounded-lg border border-[#93C5FD] bg-[#EFF6FF] px-3 py-1.5 text-xs text-[#1E40AF]"
            >
              <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                <strong className="font-semibold">ChipEV tournament ({stackBb}bb, 1bb BBA, 0% rake):</strong>{' '}
                early/mid-stage MTT baseline — does not model ICM bubbles.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Full-width above-the-fold 3-pane workbench */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-[310px_minmax(0,1fr)] lg:items-start xl:grid-cols-[310px_minmax(0,1fr)_310px]">
        {/* Left Rail: Seat Selector, Situation & Villain, and Spot Summary (keeps matrix above the fold!) */}
        <div className="flex min-w-0 flex-col gap-3">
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
            className="rounded-xl border border-[#D5DEE9] bg-white p-3.5"
          >
            {visibleSituations.length > 1 && (
              <>
            <h2 className="mb-1.5 text-xs font-semibold text-[#475569]">Situation</h2>
            <div
              role="tablist"
              aria-label="Preflop situation"
              className="grid grid-cols-3 gap-1 rounded-lg border border-[#D5DEE9] bg-[#F1F5F9] p-1"
            >
              {visibleSituations.map((tab) => {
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
                    className={`focus-ring rounded-md px-1.5 py-1.5 text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#1D4ED8] text-white shadow-2xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
              </>
            )}

            {situation !== 'open' && validVillains.length > 0 && (
              <div className="mt-3">
                <h3 className="mb-1.5 text-xs font-semibold text-[#475569]">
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
                            ? 'border-[#C83E37] bg-[#C83E37] text-white'
                            : 'border-[#D5DEE9] bg-[#F1F5F9] text-[#0F172A] hover:border-[#C83E37]/60'
                        }`}
                      >
                        {vSeat}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeChart && summary && (
              <div className="mt-3.5 border-t border-[#E6EDF5] pt-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h1 className="text-sm font-bold text-[#0F172A]">{spotTitle}</h1>
                  <span className="font-mono-num text-xs font-bold text-[#1D4ED8]">
                    {summary.playedPct.toFixed(1)}% played
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  {activeChart.summaryNote}
                </p>

                <div
                  aria-hidden="true"
                  className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-[#DDE3EC]"
                >
                  {summary.allinPct > 0 && (
                    <div style={{ width: `${summary.allinPct}%`, backgroundColor: allinPalette.bg }} />
                  )}
                  {summary.raisePct > 0 && (
                    <div style={{ width: `${summary.raisePct}%`, backgroundColor: raisePalette.bg }} />
                  )}
                  {summary.callPct > 0 && (
                    <div style={{ width: `${summary.callPct}%`, backgroundColor: '#0E7C66' }} />
                  )}
                </div>

                {activeChart.isReusedApproximation && (
                  <p className="mt-2.5 flex items-start gap-1.5 text-[11px] text-[#475569]">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
                    <span>Reused 6-max approximation (early-seat folds slightly shift card removal).</span>
                  </p>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Center Canvas: Ultra-Slim Legend Strip -> Maximized 14px 13x13 Matrix -> Instant Hover HUD */}
        <section aria-label="Preflop range chart" className="flex min-w-0 flex-col gap-2">
          {activeChart && summary ? (
            <>
              {/* Single compact Legend + Simplified + Guide bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D5DEE9] bg-white px-3.5 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 font-semibold">
                  {hasAllin && (
                    <span className="inline-flex items-center gap-1.5 text-[#0F172A]">
                      <span
                        aria-hidden="true"
                        className="h-3 w-3 rounded-xs"
                        style={{ backgroundColor: allinPalette.bg }}
                      />
                      <span>{allinLabel ?? 'All-In'}</span>
                      <span className="font-mono-num font-normal text-[#475569]">
                        {summary.allinPct.toFixed(1)}%
                      </span>
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1.5 text-[#0F172A]">
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 rounded-xs"
                      style={{ backgroundColor: raisePalette.bg }}
                    />
                    <span>{raiseLabel}</span>
                    <span className="font-mono-num font-normal text-[#475569]">
                      {summary.raisePct.toFixed(1)}%
                    </span>
                  </span>

                  {situation !== 'open' && (
                    <span className="inline-flex items-center gap-1.5 text-[#0F172A]">
                      <span aria-hidden="true" className="h-3 w-3 rounded-xs bg-[#0E7C66]" />
                      <span>Call</span>
                      <span className="font-mono-num font-normal text-[#475569]">
                        {summary.callPct.toFixed(1)}%
                      </span>
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1.5 text-[#0F172A]">
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 rounded-xs border border-[#CBD5E1] bg-[#DDE3EC]"
                    />
                    <span>Fold</span>
                    <span className="font-mono-num font-normal text-[#475569]">
                      {summary.foldPct.toFixed(1)}%
                    </span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {showGuides && (
                    <span className="hidden items-center gap-2 text-[11px] text-[#475569] xl:inline-flex">
                      <span><strong className="text-[#0F172A]">↗</strong> Suited</span>
                      <span><strong className="text-[#0F172A]">↘</strong> Pairs</span>
                      <span><strong className="text-[#0F172A]">↙</strong> Offsuit</span>
                    </span>
                  )}

                  <label className="hidden cursor-pointer items-center gap-1.5 rounded-md border border-[#D5DEE9] bg-[#F1F5F9] px-2 py-1 text-[11px] font-semibold text-[#0F172A] sm:inline-flex">
                    <input
                      type="checkbox"
                      checked={showGuides}
                      onChange={(e) => setShowGuides(e.target.checked)}
                      className="accent-[#1D4ED8]"
                    />
                    <span>Guides</span>
                  </label>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isSimplifiedView}
                    onClick={toggleSimplifiedView}
                    className="focus-ring inline-flex items-center gap-2 rounded-md border border-[#D5DEE9] bg-[#F1F5F9] px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:border-[#1D4ED8]"
                  >
                    <span>Simplified</span>
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                        isSimplifiedView ? 'bg-[#1D4ED8]' : 'bg-[#94A3B8]'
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
              </div>

              {/* MAXIMIZED 14px Quant Mono 13x13 Matrix */}
              <PreflopMatrix
                hands={activeChart.hands}
                situation={situation}
                raiseLabel={raiseLabel}
                allinLabel={allinLabel}
                isSimplifiedView={isSimplifiedView}
                showBeginnerGuides={showGuides}
                selectedHand={selectedHand}
                onSelectHand={(hand) =>
                  setSelectedHand((prev) => (prev === hand ? null : hand))
                }
                onHoverHand={setHoveredHand}
              />

              {/* Zero-Click Hover HUD Strip */}
              <div
                aria-live="polite"
                className="flex min-h-[38px] flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D5DEE9] bg-white px-3.5 py-2 text-xs"
              >
                {previewHand && previewFreq ? (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num rounded bg-[#1D4ED8] px-2 py-0.5 font-bold text-white">
                        {previewHand}
                      </span>
                      <span className="font-medium text-[#475569]">
                        {getHandTypeDescription(previewHand)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 font-semibold text-[#0F172A]">
                      {(previewFreq.allin ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="h-2.5 w-2.5 rounded-xs"
                            style={{ backgroundColor: allinPalette.bg }}
                          />
                          {allinLabel ?? 'All-In'}{' '}
                          <span className="font-mono-num">{Math.round(previewFreq.allin ?? 0)}%</span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="h-2.5 w-2.5 rounded-xs"
                          style={{ backgroundColor: raisePalette.bg }}
                        />
                        {raiseLabel}{' '}
                        <span className="font-mono-num">{Math.round(previewFreq.raise)}%</span>
                      </span>
                      {situation !== 'open' && (
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2.5 w-2.5 rounded-xs bg-[#0E7C66]" />
                          Call <span className="font-mono-num">{Math.round(previewFreq.call)}%</span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[#475569]">
                        <span className="h-2.5 w-2.5 rounded-xs bg-[#DDE3EC]" />
                        Fold <span className="font-mono-num">{Math.round(previewFreq.fold)}%</span>
                      </span>
                    </div>
                  </>
                ) : (
                  <span className="text-[#475569]">
                    Hover any hand to inspect exact frequencies — click a cell to pin its full breakdown.
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-[#D5DEE9] bg-white p-6 text-sm text-[#475569]">
              Loading {gameType === 'mtt' ? `MTT ${stackBb}bb` : '100bb Cash'} {format} charts…
            </div>
          )}
        </section>

        {/* Right Rail: Pinned Hand Detail Inspector + Spot Assumptions */}
        <div className="flex min-w-0 flex-col gap-3">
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
              className="hidden rounded-xl border border-[#D5DEE9] bg-white p-4 text-xs text-[#475569] xl:block"
            >
              <h2 className="text-sm font-bold text-[#0F172A]">Spot assumptions</h2>
              <dl className="mt-2.5 space-y-2">
                <div className="flex justify-between gap-2">
                  <dt>Format</dt>
                  <dd className="font-mono-num font-semibold text-[#0F172A]">
                    {format === '6max' ? '6-Max' : '9-Max'} {gameType === 'cash' ? 'Cash' : 'MTT'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Effective stack</dt>
                  <dd className="font-mono-num font-semibold text-[#0F172A]">{dataset.stackBb}bb</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Ante</dt>
                  <dd className="font-mono-num font-semibold text-[#0F172A]">
                    {dataset.anteBb > 0 ? `${dataset.anteBb}bb BBA` : 'None'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Rake</dt>
                  <dd className="font-mono-num font-semibold text-[#0F172A]">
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
