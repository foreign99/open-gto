import {
  MTT_STACK_DEPTHS,
  type GameType,
  type StackDepthBb,
  type TableFormat,
} from '@schema/preflop.types';
import { BookOpen, Grid3x3, Layers, Trophy } from 'lucide-react';

export type AppScreen = 'home' | 'preflop' | 'postflop' | 'solver-spike';

interface HeaderProps {
  gameType: GameType;
  onChangeGameType: (gameType: GameType) => void;
  format: TableFormat;
  onChangeFormat: (format: TableFormat) => void;
  mttStackBb: StackDepthBb;
  onChangeMttStack: (stackBb: StackDepthBb) => void;
  activeScreen: AppScreen;
  onChangeScreen: (screen: AppScreen) => void;
  onGoHome: () => void;
  onOpenGuide: () => void;
}

export function Header({
  gameType,
  onChangeGameType,
  format,
  onChangeFormat,
  mttStackBb,
  onChangeMttStack,
  activeScreen,
  onChangeScreen,
  onGoHome,
  onOpenGuide,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 w-full border-b border-[#D5DEE9] bg-white/95 backdrop-blur-xs">
      <div className="flex w-full flex-wrap items-center justify-between gap-2.5 px-3 py-2 sm:px-5 lg:px-6 xl:px-8">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onGoHome}
            aria-label="Open GTO Home"
            className="focus-ring group inline-flex items-center gap-2 rounded-lg pr-1 text-left"
          >
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D4ED8] text-base font-bold text-white transition-colors group-hover:bg-[#1E40AF]"
            >
              ♠
            </span>
            <span className="text-base font-bold tracking-tight text-[#0F172A] group-hover:text-[#1D4ED8]">
              Open GTO
            </span>
          </button>

          {gameType === 'cash' ? (
            <span className="rounded-full border border-[#D5DEE9] bg-[#F1F5F9] px-2 py-0.5 font-mono-num text-[11px] font-medium text-[#475569]">
              100bb cash
            </span>
          ) : (
            <span className="rounded-full border border-[#93C5FD] bg-[#EFF6FF] px-2 py-0.5 font-mono-num text-[11px] font-medium text-[#1E40AF]">
              MTT ChipEV · 1bb BBA
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Game Type: Cash vs Tournament */}
          <div
            role="radiogroup"
            aria-label="Game type"
            className="inline-flex rounded-lg border border-[#D5DEE9] bg-[#F1F5F9] p-0.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={gameType === 'cash'}
              onClick={() => onChangeGameType('cash')}
              className={`focus-ring rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                gameType === 'cash'
                  ? 'bg-[#1D4ED8] text-white shadow-2xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Cash
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={gameType === 'mtt'}
              onClick={() => onChangeGameType('mtt')}
              className={`focus-ring inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                gameType === 'mtt'
                  ? 'bg-[#1D4ED8] text-white shadow-2xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Trophy className="h-3 w-3" aria-hidden="true" />
              <span>MTT</span>
            </button>
          </div>

          {/* Table size: 6-Max vs 9-Max */}
          <div
            role="radiogroup"
            aria-label="Table format"
            className="inline-flex rounded-lg border border-[#D5DEE9] bg-[#F1F5F9] p-0.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={format === '6max'}
              onClick={() => onChangeFormat('6max')}
              className={`focus-ring rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                format === '6max'
                  ? 'bg-[#1D4ED8] text-white shadow-2xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              6-Max
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={format === '9max'}
              onClick={() => onChangeFormat('9max')}
              className={`focus-ring rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                format === '9max'
                  ? 'bg-[#1D4ED8] text-white shadow-2xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              9-Max
            </button>
          </div>

          {/* Stack depth selector for MTT */}
          {gameType === 'mtt' && (
            <div
              role="radiogroup"
              aria-label="Tournament stack depth"
              className="inline-flex rounded-lg border border-[#93C5FD] bg-[#EFF6FF] p-0.5"
            >
              {MTT_STACK_DEPTHS.map((depth) => (
                <button
                  key={depth}
                  type="button"
                  role="radio"
                  aria-checked={mttStackBb === depth}
                  onClick={() => onChangeMttStack(depth)}
                  className={`focus-ring rounded-md px-2 py-1 font-mono-num text-xs font-semibold transition-colors ${
                    mttStackBb === depth
                      ? 'bg-[#1E40AF] text-white shadow-2xs'
                      : 'text-[#1E40AF] hover:bg-white/70'
                  }`}
                >
                  {depth}bb
                </button>
              ))}
            </div>
          )}

          {/* Primary screen navigation */}
          <nav
            aria-label="Primary views"
            className="inline-flex rounded-lg border border-[#D5DEE9] bg-[#F1F5F9] p-0.5"
          >
            <button
              type="button"
              aria-current={activeScreen === 'preflop' ? 'page' : undefined}
              onClick={() => onChangeScreen('preflop')}
              className={`focus-ring inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                activeScreen === 'preflop'
                  ? 'bg-white text-[#0F172A] shadow-2xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Grid3x3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preflop</span>
            </button>
            <button
              type="button"
              aria-current={activeScreen === 'postflop' ? 'page' : undefined}
              onClick={() => onChangeScreen('postflop')}
              className={`focus-ring inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                activeScreen === 'postflop'
                  ? 'bg-white text-[#0F172A] shadow-2xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Postflop</span>
            </button>
          </nav>

          {/* Persistent Quick Guide drawer trigger */}
          <button
            type="button"
            onClick={onOpenGuide}
            className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-1.5 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Quick Guide</span>
          </button>
        </div>
      </div>
    </header>
  );
}
