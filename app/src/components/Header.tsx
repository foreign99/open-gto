import type { TableFormat } from '@schema/preflop.types';
import { Cpu, Grid3x3 } from 'lucide-react';

export type AppScreen = 'preflop' | 'solver-spike';

interface HeaderProps {
  format: TableFormat;
  onChangeFormat: (format: TableFormat) => void;
  activeScreen: AppScreen;
  onChangeScreen: (screen: AppScreen) => void;
}

export function Header({
  format,
  onChangeFormat,
  activeScreen,
  onChangeScreen,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#D4DCD5] bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-3 py-2.5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#174B38] text-base font-bold text-white"
          >
            ♠
          </span>
          <div className="flex items-center gap-2">
            <span className="text-base font-bold tracking-tight text-[#141C18]">Open GTO</span>
            <span className="rounded-full border border-[#D4DCD5] bg-[#F3F5F2] px-2 py-0.5 font-mono-num text-[11px] font-medium text-[#4A5A51]">
              100bb cash
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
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

          <nav aria-label="Primary views" className="inline-flex rounded-lg border border-[#D4DCD5] bg-[#F3F5F2] p-0.5">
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
