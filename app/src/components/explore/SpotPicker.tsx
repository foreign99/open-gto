import { useEffect, useState } from 'react';
import type { FlopTextureGroup, ManifestSpotEntry, PostflopManifest } from '@schema/postflop.types';
import { describePotType, describePreflopLine, formatFlopString } from '../../lib/postflop';
import { PANEL } from './cardStyle';

type Formation = PostflopManifest['formations'][number];

interface SpotPickerProps {
  spots: ManifestSpotEntry[];
  formations: Map<string, Formation>;
  selectedKey: string | null;
  onSelect: (spotKey: string) => void;
}

const TEXTURE_LABELS: Record<FlopTextureGroup, string> = {
  'ace-high-dry': 'Ace-high, few draws',
  broadway: 'High cards',
  'low-connected': 'Low and connected',
  paired: 'Paired board',
  monotone: 'All one suit',
  'two-tone': 'Two of one suit',
};

const WIDE_QUERY = '(min-width: 1024px)';

/** True from the width where the spot list sits in its own column beside the grid. */
function useIsWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(WIDE_QUERY);
    const update = () => setWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
}

export function SpotPicker({ spots, formations, selectedKey, onSelect }: SpotPickerProps) {
  const isWide = useIsWide();
  const [expanded, setExpanded] = useState(false);
  const selected = spots.find((spot) => spot.spotKey === selectedKey);
  const selectedFormation = selected ? formations.get(selected.formationId) : undefined;
  const showList = isWide || expanded || !selected;
  const choose = (spotKey: string) => {
    onSelect(spotKey);
    setExpanded(false);
  };

  return (
    <section aria-label="Solved spots" className={PANEL}>
      <h2 className="text-sm font-bold text-[var(--ink-primary)]">Pick a spot ({spots.length})</h2>
      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
        Each one starts after the flop is dealt.
      </p>

      {!isWide && selected && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="font-mono-num min-w-0 text-sm text-[var(--ink-primary)]">
            {selectedFormation ? describePreflopLine(selectedFormation) : selected.formationId},{' '}
            {formatFlopString(selected.flop)}
          </p>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((open) => !open)}
            className="focus-ring inline-flex min-h-10 shrink-0 items-center rounded-lg border border-[var(--border-strong)] px-3 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-raised)]"
          >
            {expanded ? 'Hide spots' : 'Change spot'}
          </button>
        </div>
      )}

      {spots.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--ink-muted)]">No solved spots are available yet.</p>
      ) : showList ? (
        <ul className="mt-3 space-y-2">
          {spots.map((spot) => {
            const formation = formations.get(spot.formationId);
            const isSelected = spot.spotKey === selectedKey;
            return (
              <li key={spot.spotKey}>
                <button
                  type="button"
                  onClick={() => choose(spot.spotKey)}
                  aria-pressed={isSelected}
                  className={`focus-ring flex min-h-11 w-full flex-col items-start rounded-lg border p-2.5 text-left transition-colors ${
                    isSelected
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-raised)]'
                  }`}
                >
                  <span className="text-sm font-semibold text-[var(--ink-primary)]">
                    {formation ? describePreflopLine(formation) : spot.formationId}
                  </span>
                  <span className="font-mono-num mt-0.5 text-sm text-[var(--ink-primary)]">
                    Flop: {formatFlopString(spot.flop)}
                  </span>
                  <span className="mt-0.5 text-xs text-[var(--ink-muted)]">
                    {TEXTURE_LABELS[spot.texture] ?? spot.texture}
                    {formation && describePotType(formation.potType)
                      ? `. ${describePotType(formation.potType)}`
                      : ''}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
