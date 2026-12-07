import type { GameType, TableFormat } from '@schema/preflop.types';
import { Monitor, Trophy, Users } from 'lucide-react';
import { useState } from 'react';

interface LandingGateProps {
  onSelect: (gameType: GameType, format: TableFormat) => void;
}

export function LandingGate({ onSelect }: LandingGateProps) {
  const [gameType, setGameType] = useState<GameType>('cash');

  return (
    <main className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-3xl flex-col justify-center px-4 py-12">
      <div className="mb-8 flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#174B38] text-lg font-bold text-white shadow-xs"
        >
          ♠
        </span>
        <span className="text-lg font-bold tracking-tight text-[#141C18]">Open GTO</span>
        <span className="rounded-full border border-[#D4DCD5] bg-white px-2.5 py-0.5 font-mono-num text-xs font-medium text-[#4A5A51]">
          Cash &amp; MTT
        </span>
      </div>

      <h1 className="max-w-[26ch] text-3xl font-bold tracking-tight text-[#141C18] sm:text-4xl">
        Learn baseline poker strategy without decoding raw solver walls.
      </h1>
      <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-[#4A5A51]">
        Free, open-source No-Limit Hold&apos;em study charts and an in-browser postflop solver.
        Choose your game and table size — you can switch anytime from the header.
      </p>

      <div className="mt-7">
        <div
          role="radiogroup"
          aria-label="Game type"
          className="inline-flex rounded-xl border border-[#D4DCD5] bg-white p-1"
        >
          <button
            type="button"
            role="radio"
            aria-checked={gameType === 'cash'}
            onClick={() => setGameType('cash')}
            className={`focus-ring rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              gameType === 'cash'
                ? 'bg-[#174B38] text-white'
                : 'text-[#4A5A51] hover:text-[#141C18]'
            }`}
          >
            Cash game (100bb)
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={gameType === 'mtt'}
            onClick={() => setGameType('mtt')}
            className={`focus-ring inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              gameType === 'mtt'
                ? 'bg-[#174B38] text-white'
                : 'text-[#4A5A51] hover:text-[#141C18]'
            }`}
          >
            <Trophy className="h-4 w-4" aria-hidden="true" />
            <span>Tournament (MTT ChipEV)</span>
          </button>
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onSelect(gameType, '6max')}
          className="focus-ring group flex flex-col items-start rounded-xl border-2 border-[#D4DCD5] bg-white p-5 text-left transition-colors hover:border-[#174B38]"
        >
          <div className="flex w-full items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EAEFEA] text-[#174B38]">
              <Monitor className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-mono-num text-xs font-medium text-[#4A5A51]">
              {gameType === 'cash' ? '6 seats · 100bb' : '6 seats · 40bb / 20bb'}
            </span>
          </div>
          <span className="mt-4 text-lg font-bold text-[#141C18]">
            6-Max {gameType === 'cash' ? '(online cash)' : '(MTT)'}
          </span>
          <span className="mt-1 text-sm leading-relaxed text-[#4A5A51]">
            {gameType === 'cash'
              ? 'Standard 6-handed online cash ring: UTG, HJ, CO, BTN, SB, and BB.'
              : '6-handed tournament baselines with 0% rake and 1bb Big Blind Ante.'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelect(gameType, '9max')}
          className="focus-ring group flex flex-col items-start rounded-xl border-2 border-[#D4DCD5] bg-white p-5 text-left transition-colors hover:border-[#174B38]"
        >
          <div className="flex w-full items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EBF1FA] text-[#24416B]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-mono-num text-xs font-medium text-[#4A5A51]">
              {gameType === 'cash' ? '9 seats · 100bb' : '9 seats · 40bb / 20bb'}
            </span>
          </div>
          <span className="mt-4 text-lg font-bold text-[#141C18]">
            9-Max {gameType === 'cash' ? '(live cash)' : '(MTT)'}
          </span>
          <span className="mt-1 text-sm leading-relaxed text-[#4A5A51]">
            {gameType === 'cash'
              ? 'Full 9-handed live ring: UTG, UTG+1, UTG+2, LJ, HJ, CO, BTN, SB, and BB.'
              : 'Full-ring 9-max MTT ChipEV baselines with Big Blind Ante and shove spots.'}
          </span>
        </button>
      </div>

      <p className="mt-8 text-xs leading-relaxed text-[#4A5A51]">
        Off-table study tool only. Never use solvers or charts during live or online play.
        Heads-up postflop baselines only; tournament mode models ChipEV (not ICM bubbles).
      </p>
    </main>
  );
}
