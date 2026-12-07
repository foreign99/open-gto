import type { GameType, TableFormat } from '@schema/preflop.types';
import {
  ArrowRight,
  BookOpen,
  Grid3x3,
  Layers,
  Monitor,
  Trophy,
  Users,
} from 'lucide-react';
import { useState } from 'react';

interface LandingGateProps {
  initialGameType: GameType;
  onSelectPreflop: (gameType: GameType, format: TableFormat) => void;
  onOpenPostflop: (gameType: GameType, format: TableFormat) => void;
  onOpenGuide: () => void;
}

interface DemoHandAction {
  label: string;
  pct: number;
  bg: string;
}

interface DemoHandSample {
  id: string;
  cards: string;
  category: string;
  title: string;
  actions: DemoHandAction[];
  why: string;
}

const DEMO_HANDS: readonly DemoHandSample[] = [
  {
    id: 'ak',
    cards: 'A♥ K♦',
    category: 'Top Pair',
    title: 'A♥ K♦ — Top Pair, Top Kicker',
    actions: [
      { label: 'Check', pct: 20, bg: '#0E7C66' },
      { label: 'Bet 33%', pct: 55, bg: '#F4A261' },
      { label: 'Bet 75%', pct: 25, bg: '#C83E37' },
    ],
    why: 'Bets 80% of the time (mostly 33% pot) to extract value from weaker Aces and pairs while keeping BB’s wide defending range in.',
  },
  {
    id: '98s',
    cards: '9♥ 8♥',
    category: 'Backdoor Draw',
    title: '9♥ 8♥ — Backdoor Flush & Straight Draw',
    actions: [
      { label: 'Check', pct: 45, bg: '#0E7C66' },
      { label: 'Bet 33%', pct: 40, bg: '#F4A261' },
      { label: 'Bet 75%', pct: 15, bg: '#C83E37' },
    ],
    why: 'Clean semi-bluff candidate: bets ~55% because turning a heart or straight card lets you barrel profitably on later streets.',
  },
  {
    id: 'kq',
    cards: 'K♣ Q♣',
    category: 'High Card / Air',
    title: 'K♣ Q♣ — High Card (Backdoor Clubs)',
    actions: [
      { label: 'Check', pct: 75, bg: '#0E7C66' },
      { label: 'Bet 33%', pct: 25, bg: '#F4A261' },
    ],
    why: 'Checks 75% to realize showdown value and see a free turn card — betting mostly gets called by better hands and folds out worse.',
  },
];

export function LandingGate({
  initialGameType,
  onSelectPreflop,
  onOpenPostflop,
  onOpenGuide,
}: LandingGateProps) {
  const [gameType, setGameType] = useState<GameType>(initialGameType);
  const [demoIdx, setDemoIdx] = useState<number>(0);

  const activeDemo = DEMO_HANDS[demoIdx] ?? DEMO_HANDS[0];

  return (
    <div className="flex flex-col">
      {/* Minimal clean front-door top bar */}
      <header className="w-full border-b border-[#D5DEE9] bg-white/95 backdrop-blur-xs">
        <div className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D4ED8] text-base font-bold text-white shadow-2xs"
            >
              ♠
            </span>
            <span className="text-base font-bold tracking-tight text-[#0F172A]">Open GTO</span>
            <span className="rounded-full border border-[#D5DEE9] bg-[#F1F5F9] px-2.5 py-0.5 font-mono-num text-[11px] font-medium text-[#475569]">
              Free · Open Source
            </span>
          </div>

          <nav aria-label="Quick navigation" className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectPreflop(gameType, '6max')}
              className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-[#D5DEE9] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1D4ED8]"
            >
              <Grid3x3 className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
              <span>Preflop</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenPostflop(gameType, '6max')}
              className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-[#D5DEE9] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1D4ED8]"
            >
              <Layers className="h-3.5 w-3.5 text-[#0E7C66]" aria-hidden="true" />
              <span>Postflop</span>
            </button>
            <button
              type="button"
              onClick={onOpenGuide}
              className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-[#93C5FD] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Quick Guide</span>
            </button>
          </nav>
        </div>
      </header>

      <main className="w-full px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
        {/* Split Hero */}
        <div className="grid gap-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center">
          {/* Left: Instant Workspace Launcher */}
          <div className="min-w-0">
            <h1 className="max-w-[22ch] text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
              Learn baseline poker strategy without decoding raw solver walls.
            </h1>
            <p className="mt-3 max-w-[60ch] text-sm leading-relaxed text-[#475569] sm:text-base">
              Free, open-source No-Limit Hold&apos;em study charts and an in-browser WebAssembly
              solver. Pick your game format to jump straight into a 13×13 range chart.
            </p>

            {/* Inline Game Type Toggle */}
            <div className="mt-5">
              <div
                role="radiogroup"
                aria-label="Game type"
                className="inline-flex rounded-xl border border-[#D5DEE9] bg-white p-1"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={gameType === 'cash'}
                  onClick={() => setGameType('cash')}
                  className={`focus-ring rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                    gameType === 'cash'
                      ? 'bg-[#1D4ED8] text-white shadow-2xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Cash game (100bb)
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={gameType === 'mtt'}
                  onClick={() => setGameType('mtt')}
                  className={`focus-ring inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                    gameType === 'mtt'
                      ? 'bg-[#1D4ED8] text-white shadow-2xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tournament (MTT ChipEV)</span>
                </button>
              </div>
            </div>

            {/* Instant 6-Max / 9-Max Launch Cards */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onSelectPreflop(gameType, '6max')}
                className="focus-ring group flex flex-col items-start rounded-xl border-2 border-[#D5DEE9] bg-white p-4 text-left transition-colors hover:border-[#1D4ED8]"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1D4ED8]">
                    <Monitor className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="font-mono-num text-[11px] font-semibold text-[#475569]">
                    {gameType === 'cash' ? '6 seats · 100bb' : '6 seats · 40bb / 20bb'}
                  </span>
                </div>
                <span className="mt-3 flex w-full items-center justify-between text-base font-bold text-[#0F172A]">
                  <span>6-Max {gameType === 'cash' ? '(online cash)' : '(MTT)'}</span>
                  <ArrowRight
                    className="h-4 w-4 text-[#475569] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1D4ED8]"
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-1 text-xs leading-relaxed text-[#475569]">
                  {gameType === 'cash'
                    ? 'Standard 6-handed online ring: UTG, HJ, CO, BTN, SB, and BB.'
                    : '6-handed tournament baselines with 0% rake and 1bb Big Blind Ante.'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSelectPreflop(gameType, '9max')}
                className="focus-ring group flex flex-col items-start rounded-xl border-2 border-[#D5DEE9] bg-white p-4 text-left transition-colors hover:border-[#1D4ED8]"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E6F4F1] text-[#0E7C66]">
                    <Users className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="font-mono-num text-[11px] font-semibold text-[#475569]">
                    {gameType === 'cash' ? '9 seats · 100bb' : '9 seats · 40bb / 20bb'}
                  </span>
                </div>
                <span className="mt-3 flex w-full items-center justify-between text-base font-bold text-[#0F172A]">
                  <span>9-Max {gameType === 'cash' ? '(live cash)' : '(MTT)'}</span>
                  <ArrowRight
                    className="h-4 w-4 text-[#475569] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1D4ED8]"
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-1 text-xs leading-relaxed text-[#475569]">
                  {gameType === 'cash'
                    ? 'Full 9-handed live ring: UTG, UTG+1, UTG+2, LJ, HJ, CO, BTN, SB, BB.'
                    : 'Full-ring 9-max MTT ChipEV baselines with Big Blind Ante and shoves.'}
                </span>
              </button>
            </div>

            {/* Direct Secondary Shortcuts */}
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenPostflop(gameType, '6max')}
                className="focus-ring inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF]"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Explore Solved Postflop + Live River Solver</span>
              </button>
              <button
                type="button"
                onClick={onOpenGuide}
                className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-[#D5DEE9] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1D4ED8]"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                <span>Read the 2-Minute Quick Guide</span>
              </button>
            </div>

            {/* Honest Open-Source Facts Strip */}
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-[#D5DEE9] pt-4 text-xs text-[#475569]">
              <span>
                <strong className="text-[#0F172A]">Engine:</strong> postflop-solver (Rust → WASM)
              </span>
              <span>
                <strong className="text-[#0F172A]">Cost:</strong> $0 forever (AGPL-3.0)
              </span>
              <span>
                <strong className="text-[#0F172A]">Privacy:</strong> 100% browser-local
              </span>
            </div>
          </div>

          {/* Right: Live "Try It in 5 Seconds" Interactive Hand Preview */}
          <section
            aria-label="Interactive hand strategy preview"
            className="min-w-0 rounded-2xl border border-[#D5DEE9] bg-white p-5 shadow-2xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E6EDF5] pb-3">
              <div>
                <p className="text-xs font-semibold text-[#1D4ED8]">
                  Try it in 5 seconds · Sample solver breakdown
                </p>
                <h2 className="mt-0.5 text-sm font-bold text-[#0F172A]">
                  BTN vs BB (100bb Cash) · Flop{' '}
                  <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 font-mono-num text-[#1D4ED8]">
                    A♠ 7♦ 2♣
                  </span>
                </h2>
              </div>
              <span className="rounded-md bg-[#F1F5F9] px-2 py-1 font-mono-num text-[11px] font-semibold text-[#475569]">
                BB checks → BTN acts
              </span>
            </div>

            <p className="mt-3 text-xs text-[#475569]">
              Pick any sample hand below to see how Open GTO translates solver output into plain
              English:
            </p>

            <div
              role="radiogroup"
              aria-label="Sample hands on A♠ 7♦ 2♣"
              className="mt-3 grid grid-cols-3 gap-2"
            >
              {DEMO_HANDS.map((hand, idx) => {
                const isSelected = idx === demoIdx;
                return (
                  <button
                    key={hand.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setDemoIdx(idx)}
                    className={`focus-ring rounded-xl border p-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-2 border-[#1D4ED8] bg-[#EFF6FF]'
                        : 'border-[#D5DEE9] bg-[#F8FAFC] hover:border-[#1D4ED8]'
                    }`}
                  >
                    <div className="font-mono-num text-sm font-bold text-[#0F172A]">
                      {hand.cards}
                    </div>
                    <div className="mt-0.5 text-[11px] font-medium text-[#475569]">
                      {hand.category}
                    </div>
                  </button>
                );
              })}
            </div>

            <div
              aria-live="polite"
              className="mt-4 rounded-xl border border-[#E6EDF5] bg-[#F8FAFC] p-3.5"
            >
              <div className="text-xs font-bold text-[#0F172A]">{activeDemo.title}</div>

              <div
                aria-hidden="true"
                className="mt-2.5 flex h-3 w-full overflow-hidden rounded-full bg-[#DDE3EC]"
              >
                {activeDemo.actions.map((act) => (
                  <div
                    key={act.label}
                    style={{ width: `${act.pct}%`, backgroundColor: act.bg }}
                  />
                ))}
              </div>

              <div className="mt-2.5 flex flex-wrap gap-3 text-xs font-semibold text-[#0F172A]">
                {activeDemo.actions.map((act) => (
                  <span key={act.label} className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: act.bg }}
                    />
                    <span>{act.label}</span>
                    <span className="font-mono-num text-[#475569]">{act.pct}%</span>
                  </span>
                ))}
              </div>

              <p className="mt-2.5 text-xs leading-relaxed text-[#334155]">{activeDemo.why}</p>
            </div>

            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => onOpenPostflop('cash', '6max')}
                className="focus-ring inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF]"
              >
                <span>Open full A♠ 7♦ 2♣ postflop tree</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </section>
        </div>

        {/* Lower 3-Column Strip: How It Works + Beginner Path + Honest Scope */}
        <section
          aria-label="How Open GTO works"
          className="mt-8 grid gap-4 border-t border-[#D5DEE9] pt-6 sm:grid-cols-3"
        >
          <div className="rounded-xl border border-[#D5DEE9] bg-white p-4">
            <h2 className="text-xs font-bold text-[#1D4ED8]">How it stays free (~$0/mo)</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
              Flops and turns are pre-solved offline in Rust and compressed into ~3 KB binary
              chunks. Rivers are never stored — your browser solves them live in ~50 ms using
              multi-threaded WebAssembly.
            </p>
          </div>
          <div className="rounded-xl border border-[#D5DEE9] bg-white p-4">
            <h2 className="text-xs font-bold text-[#0E7C66]">Recommended beginner path</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
              1. Master Preflop Opens in Simplified View. 2. Read Postflop Hand Groups before raw
              grids. 3. Deal Turn &amp; River cards to see how board texture shifts bet sizes.
            </p>
          </div>
          <div className="rounded-xl border border-[#D5DEE9] bg-white p-4">
            <h2 className="text-xs font-bold text-[#0F172A]">Honest study scope</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
              Strictly an off-table study tool — never use during live or online play. Postflop
              trees model heads-up baselines; Tournament mode models ChipEV (no ICM bubble payouts).
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
