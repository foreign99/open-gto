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

export function SpotPicker({ spots, formations, selectedKey, onSelect }: SpotPickerProps) {
  return (
    <section aria-label="Solved spots" className={PANEL}>
      <h2 className="text-sm font-bold text-[var(--ink-primary)]">Pick a spot ({spots.length})</h2>
      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
        Each one starts after the flop is dealt.
      </p>

      {spots.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--ink-muted)]">No solved spots are available yet.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {spots.map((spot) => {
            const formation = formations.get(spot.formationId);
            const isSelected = spot.spotKey === selectedKey;
            return (
              <li key={spot.spotKey}>
                <button
                  type="button"
                  onClick={() => onSelect(spot.spotKey)}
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
      )}
    </section>
  );
}
