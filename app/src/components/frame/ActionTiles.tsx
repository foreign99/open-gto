import type { Ref } from 'react';
import type { ActionKind } from '../../lib/action-kind';
import { NOT_SOLVED_HINT } from '../../lib/hand-play';
import { signedBb, tilePercent } from '../../lib/hand-line';
import '../../styles/frame.css';

export interface Tile {
  id: string;
  name: string;
  /** The size as a small line under the name: "2.5bb" or "1.8bb". */
  size?: string | null;
  /** The name with its size, for a row and a screen reader: "Raise 2.5bb", "Bet 33% (1.8bb)". Defaults to name and size. */
  full?: string;
  kind: ActionKind;
  /** Percent of the range that takes the action. */
  pct?: number;
  combos?: number;
  /** The small line under the percent, when it is not the combinations and EV: a drill's value and tag. */
  sub?: string;
  /** What the percent is a share of, for a screen reader. A drill says "of the time". */
  pctOf?: string;
  evBb?: number | null;
  /** The action has no chart behind it yet. */
  unsolved?: boolean;
  /** The key that answers with it, in a drill. */
  shortcut?: string;
  /** Postflop colors, which come from the bet size: a CSS color for the tile and the ink on it. */
  fill?: string;
  ink?: string;
  /** The stripe that marks the largest bets. */
  hatch?: boolean;
}

interface ActionTilesProps {
  tiles: readonly Tile[];
  onTake: (id: string) => void;
  /** Show the percent, combinations and EV. A drill hides them until the answer is given. */
  showFigures: boolean;
  label: string;
  /** Marks the tile a drill answer picked. */
  pickedId?: string | null;
  /** In a drill, the buttons stop taking answers once one was given. */
  locked?: boolean;
  groupRef?: Ref<HTMLDivElement>;
}

/** A tile's name with its size, as a row of the selected hand and a screen reader say it. */
export function fullName(tile: Pick<Tile, 'name' | 'size' | 'full'>): string {
  return tile.full ?? (tile.size ? `${tile.name} ${tile.size}` : tile.name);
}

function figures(tile: Tile): string {
  if (tile.sub !== undefined) return tile.sub;
  const parts = [`${Math.round(tile.combos ?? 0)} combos`];
  if (tile.evBb !== null && tile.evBb !== undefined) parts.push(`EV ${signedBb(tile.evBb)}`);
  return parts.join(' · ');
}

function spoken(tile: Tile, showFigures: boolean): string {
  const base = fullName(tile);
  const said = showFigures && tile.pct !== undefined ? `${base}, ${tilePercent(tile.pct)} ${tile.pctOf ?? 'of the range'}${figures(tile) ? `, ${figures(tile)}` : ''}` : base;
  return tile.unsolved ? `${said}. ${NOT_SOLVED_HINT}` : said;
}

/** The choices of the seat to act as large tiles: each takes its action when pressed, as the strip does. */
export function ActionTiles({ tiles, onTake, showFigures, label, pickedId = null, locked = false, groupRef }: ActionTilesProps) {
  return (
    <div ref={groupRef} role="group" aria-label={label} tabIndex={groupRef ? -1 : undefined} className="of-tiles">
      {[...tiles].reverse().map((tile) => (
        <button
          key={tile.id}
          type="button"
          className="of-tile of-k focus-ring"
          data-kind={tile.kind}
          data-picked={pickedId === tile.id ? '' : undefined}
          data-hatch={tile.hatch ? '' : undefined}
          style={tile.fill ? ({ '--k-fill': tile.fill, '--k-ink': tile.ink ?? 'var(--act-call-ink)' } as React.CSSProperties) : undefined}
          disabled={tile.unsolved}
          aria-disabled={locked ? 'true' : undefined}
          aria-label={spoken(tile, showFigures)}
          aria-keyshortcuts={tile.shortcut}
          title={tile.unsolved ? NOT_SOLVED_HINT : fullName(tile)}
          onClick={() => !locked && onTake(tile.id)}
        >
          <span className="of-tile-name">{tile.name}</span>
          <span className="of-tile-size">{tile.size ?? '\u00a0'}</span>
          {showFigures && tile.pct !== undefined && (
            <>
              <span className="of-tile-pct">{tilePercent(tile.pct)}</span>
              {figures(tile) !== '' && <span className="of-tile-sub">{figures(tile)}</span>}
            </>
          )}
        </button>
      ))}
    </div>
  );
}
