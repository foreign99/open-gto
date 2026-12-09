import { useEffect, useState } from 'react';
import type { FlopTextureGroup, ManifestSpotEntry, PostflopManifest } from '@schema/postflop.types';
import { describePotType, describePreflopLine, formatFlopString } from '../../lib/postflop';
import { BUTTON_BASE } from './cardStyle';
import { SuitText } from './Cards';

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
    <section aria-label="Solved spots" className="explore-group">
      <h2 className="eyebrow">Pick a spot ({spots.length})</h2>
      <p className="mt-1 text-[0.8125rem] text-[var(--ink-muted)]">
        Each one starts after the flop is dealt.
      </p>

      {!isWide && selected && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="font-num min-w-0 text-sm text-[var(--ink-primary)]">
            {selectedFormation ? describePreflopLine(selectedFormation) : selected.formationId},{' '}
            <SuitText text={formatFlopString(selected.flop)} />
          </p>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((open) => !open)}
            className={`${BUTTON_BASE} shrink-0`}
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
                  className={`focus-ring flex min-h-11 w-full flex-col items-start rounded-xl px-3.5 py-3 text-left transition-colors ${
                    isSelected
                      ? 'bg-[var(--brand-soft)] shadow-[inset_0_0_0_1px_var(--brand-lo)]'
                      : 'bg-[var(--bg-raised)] shadow-[inset_0_1px_0_rgb(255_255_255/0.045),0_0_0_1px_var(--border-hairline)] hover:bg-[var(--bg-overlay)]'
                  }`}
                >
                  <span className="text-sm font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
                    {formation ? describePreflopLine(formation) : spot.formationId}
                  </span>
                  <span className="font-num mt-1 text-sm text-[var(--ink-primary)]">
                    Flop: <SuitText text={formatFlopString(spot.flop)} />
                  </span>
                  <span className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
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
