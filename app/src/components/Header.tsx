import {
  MTT_STACK_DEPTHS,
  type GameType,
  type StackDepthBb,
  type TableFormat,
} from '@schema/preflop.types';
import { Cpu, Grid3x3, Layers, Trophy } from 'lucide-react';

export type AppScreen = 'preflop' | 'postflop' | 'solver-spike';

interface HeaderProps {
  gameType: GameType;
  onChangeGameType: (gameType: GameType) => void;
  format: TableFormat;
  onChangeFormat: (format: TableFormat) => void;
  mttStackBb: StackDepthBb;
  onChangeMttStack: (stackBb: StackDepthBb) => void;
  activeScreen: AppScreen;
  onChangeScreen: (screen: AppScreen) => void;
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
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 w-full border-b border-[#D4DCD5] bg-white/95 backdrop-blur-xs">
      <div className="flex w-full flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:px-5 lg:px-6 xl:px-8">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#174B38] text-base font-bold text-white"
          >
            ♠
          </span>
          <span className="text-base font-bold tracking-tight text-[#141C18]">Open GTO</span>
          {gameType === 'cash' ? (
            <span className="rounded-full border border-[#D4DCD5] bg-[#F3F5F2] px-2 py-0.5 font-mono-num text-[11px] font-medium text-[#4A5A51]">
              100bb cash
            </span>
          ) : (
            <span className="rounded-full border border-[#8DA8CE]/70 bg-[#EBF1FA] px-2 py-0.5 font-mono-num text-[11px] font-medium text-[#24416B]">
              MTT ChipEV · 1bb BBA
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Game Type: Cash vs Tournament */}
          <div
            role="radiogroup"
            aria-label="Game type"
            className="inline-flex rounded-lg border border-[#D4DCD5] bg-[#F3F5F2] p-0.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={gameType === 'cash'}
              onClick={() => onChangeGameType('cash')}
              className={`focus-ring rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                gameType === 'cash'
                  ? 'bg-[#174B38] text-white shadow-2xs'
                  : 'text-[#4A5A51] hover:text-[#141C18]'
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
                  ? 'bg-[#174B38] text-white shadow-2xs'
                  : 'text-[#4A5A51] hover:text-[#141C18]'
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
            className="inline-flex rounded-lg border border-[#D4DCD5] bg-[#F3F5F2] p-0.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={format === '6max'}
              onClick={() => onChangeFormat('6max')}
              className={`focus-ring rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                format === '6max'
                  ? 'bg-[#174B38] text-white shadow-2xs'
                  : 'text-[#4A5A51] hover:text-[#141C18]'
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
                  ? 'bg-[#174B38] text-white shadow-2xs'
                  : 'text-[#4A5A51] hover:text-[#141C18]'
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
              className="inline-flex rounded-lg border border-[#8DA8CE]/70 bg-[#EBF1FA] p-0.5"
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
                      ? 'bg-[#24416B] text-white shadow-2xs'
                      : 'text-[#24416B] hover:bg-white/60'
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
            className="inline-flex rounded-lg border border-[#D4DCD5] bg-[#F3F5F2] p-0.5"
          >
            <button
              type="button"
              aria-current={activeScreen === 'preflop' ? 'page' : undefined}
              onClick={() => onChangeScreen('preflop')}
              className={`focus-ring inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                activeScreen === 'preflop'
                  ? 'bg-white text-[#141C18] shadow-2xs'
                  : 'text-[#4A5A51] hover:text-[#141C18]'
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
                  ? 'bg-white text-[#141C18] shadow-2xs'
                  : 'text-[#4A5A51] hover:text-[#141C18]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Postflop</span>
            </button>
            <button
              type="button"
              aria-current={activeScreen === 'solver-spike' ? 'page' : undefined}
              onClick={() => onChangeScreen('solver-spike')}
              className={`focus-ring inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                activeScreen === 'solver-spike'
                  ? 'bg-white text-[#141C18] shadow-2xs'
                  : 'text-[#4A5A51] hover:text-[#141C18]'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              <span>WASM Spike</span>
            </button>
          </nav>
        </div>
      </div>
    </header>
  );
}
