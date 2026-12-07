import type { TableFormat } from '@schema/preflop.types';
import { Monitor, Users } from 'lucide-react';

interface LandingGateProps {
  onSelectFormat: (format: TableFormat) => void;
}

export function LandingGate({ onSelectFormat }: LandingGateProps) {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-2xl flex-col justify-center px-4 py-12">
      <div className="mb-8 flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#174B38] text-lg font-bold text-white shadow-xs"
        >
          ♠
        </span>
        <span className="text-lg font-bold tracking-tight text-[#141C18]">Open GTO</span>
        <span className="rounded-full border border-[#D4DCD5] bg-white px-2.5 py-0.5 font-mono-num text-xs font-medium text-[#4A5A51]">
          100bb cash
        </span>
      </div>

      <h1 className="max-w-[26ch] text-3xl font-bold tracking-tight text-[#141C18] sm:text-4xl">
        Learn baseline poker strategy without decoding raw solver walls.
      </h1>
      <p className="mt-3 max-w-[58ch] text-base leading-relaxed text-[#4A5A51]">
        Free, open-source 100bb No-Limit Hold&apos;em study charts that run right in your browser.
        Pick the table you play most — you can switch anytime from the header.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onSelectFormat('6max')}
          className="focus-ring group flex flex-col items-start rounded-xl border-2 border-[#D4DCD5] bg-white p-5 text-left transition-colors hover:border-[#174B38]"
        >
          <div className="flex w-full items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EAEFEA] text-[#174B38]">
              <Monitor className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-mono-num text-xs font-medium text-[#4A5A51]">6 seats</span>
          </div>
          <span className="mt-4 text-lg font-bold text-[#141C18]">6-Max (online)</span>
          <span className="mt-1 text-sm leading-relaxed text-[#4A5A51]">
            Standard online cash ring: UTG, HJ, CO, BTN, SB, and BB.
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectFormat('9max')}
          className="focus-ring group flex flex-col items-start rounded-xl border-2 border-[#D4DCD5] bg-white p-5 text-left transition-colors hover:border-[#174B38]"
        >
          <div className="flex w-full items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EBF1FA] text-[#24416B]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-mono-num text-xs font-medium text-[#4A5A51]">9 seats</span>
          </div>
          <span className="mt-4 text-lg font-bold text-[#141C18]">9-Max (live)</span>
          <span className="mt-1 text-sm leading-relaxed text-[#4A5A51]">
            Full live casino ring with UTG, UTG+1, UTG+2, LJ, HJ, CO, BTN, SB, and BB.
          </span>
        </button>
      </div>

      <p className="mt-8 text-xs leading-relaxed text-[#4A5A51]">
        Off-table study tool only. Never use solvers or charts during live or online play.
        Heads-up postflop baselines only.
      </p>
    </main>
  );
}
