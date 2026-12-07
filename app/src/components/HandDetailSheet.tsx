import type { HandFrequencies, Situation } from '@schema/preflop.types';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { describeHandGuidance, getHandTypeDescription } from '../lib/preflop';
import { getPreflopAllinColor, getPreflopRaiseColor } from './PreflopMatrix';

interface HandDetailSheetProps {
  hand: string | null;
  frequencies: HandFrequencies | null;
  situation: Situation;
  raiseLabel: string;
  allinLabel?: string;
  spotTitle: string;
  onClose: () => void;
}

export function HandDetailSheet({
  hand,
  frequencies,
  situation,
  raiseLabel,
  allinLabel,
  spotTitle,
  onClose,
}: HandDetailSheetProps) {
  useEffect(() => {
    if (!hand) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hand, onClose]);

  const raisePalette = getPreflopRaiseColor(situation);
  const allinPalette = getPreflopAllinColor();
  const allinPct = frequencies?.allin ?? 0;
  const showAllin = Boolean(allinLabel) || allinPct > 0;

  const detailContent =
    hand && frequencies ? (
      <div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono-num text-2xl font-bold text-[#141C18]">{hand}</span>
              <span className="text-xs text-[#4A5A51]">{getHandTypeDescription(hand)}</span>
            </div>
            <p className="mt-0.5 text-xs text-[#4A5A51]">{spotTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close hand detail"
            className="focus-ring rounded-lg border border-[#D4DCD5] p-1.5 text-[#4A5A51] hover:bg-[#F3F5F2] hover:text-[#141C18]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          aria-hidden="true"
          className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-[#E3E8E5]"
        >
          {allinPct > 0 && (
            <div style={{ width: `${allinPct}%`, backgroundColor: allinPalette.bg }} />
          )}
          {frequencies.raise > 0 && (
            <div style={{ width: `${frequencies.raise}%`, backgroundColor: raisePalette.bg }} />
          )}
          {frequencies.call > 0 && (
            <div style={{ width: `${frequencies.call}%`, backgroundColor: '#1B7A47' }} />
          )}
          {frequencies.fold > 0 && (
            <div style={{ width: `${frequencies.fold}%`, backgroundColor: '#C9D3CE' }} />
          )}
        </div>

        <dl className={`mt-4 grid gap-2 ${showAllin ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {showAllin && (
            <div className="rounded-lg border border-[#D4DCD5] bg-[#F8FAF8] p-2.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-[#4A5A51]">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-xs"
                  style={{ backgroundColor: allinPalette.bg }}
                />
                {allinLabel ?? 'All-In'}
              </dt>
              <dd className="mt-1 font-mono-num text-lg font-bold text-[#141C18]">
                {Math.round(allinPct)}%
              </dd>
            </div>
          )}

          <div className="rounded-lg border border-[#D4DCD5] bg-[#F8FAF8] p-2.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-[#4A5A51]">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-xs"
                style={{ backgroundColor: raisePalette.bg }}
              />
              {raiseLabel}
            </dt>
            <dd className="mt-1 font-mono-num text-lg font-bold text-[#141C18]">
              {Math.round(frequencies.raise)}%
            </dd>
          </div>

          <div className="rounded-lg border border-[#D4DCD5] bg-[#F8FAF8] p-2.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-[#4A5A51]">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-xs bg-[#1B7A47]" />
              Call
            </dt>
            <dd className="mt-1 font-mono-num text-lg font-bold text-[#141C18]">
              {Math.round(frequencies.call)}%
            </dd>
          </div>

          <div className="rounded-lg border border-[#D4DCD5] bg-[#F8FAF8] p-2.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-[#4A5A51]">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-xs bg-[#C9D3CE]" />
              Fold
            </dt>
            <dd className="mt-1 font-mono-num text-lg font-bold text-[#141C18]">
              {Math.round(frequencies.fold)}%
            </dd>
          </div>
        </dl>

        <p className="mt-3.5 text-sm leading-relaxed text-[#141C18]">
          {describeHandGuidance(hand, frequencies, raiseLabel, allinLabel)}
        </p>
      </div>
    ) : (
      <div className="text-sm text-[#4A5A51]">
        <p className="font-semibold text-[#141C18]">Tap any hand in the grid</p>
        <p className="mt-1 text-xs leading-relaxed">
          Inspect exact raise, shove, call, and fold percentages along with combo counts and a
          plain-English beginner baseline.
        </p>
      </div>
    );

  return (
    <>
      <aside
        aria-label="Selected hand frequencies"
        className="hidden rounded-xl border border-[#D4DCD5] bg-white p-4 xl:block"
      >
        {detailContent}
      </aside>

      {hand && frequencies && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${hand} strategy details`}
          className="fixed inset-0 z-50 flex items-end bg-[#141C18]/45 xl:hidden"
          onClick={onClose}
        >
          <div
            className="w-full rounded-t-2xl border-t border-[#D4DCD5] bg-white p-5 pb-7 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#D4DCD5]" aria-hidden="true" />
            {detailContent}
          </div>
        </div>
      )}
    </>
  );
}
