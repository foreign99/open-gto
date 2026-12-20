import type { CSSProperties, ReactNode } from 'react';
import type { ActionKind } from '../../lib/action-kind';
import { formatShare } from '../../lib/vs-raise-labels';
import '../../styles/frame.css';

/** How an action is drawn in a swatch, a bar and a tile: one of the kinds, or a color the chart chooses. */
export interface Look {
  kind: ActionKind;
  fill?: string;
  ink?: string;
  /** A stripe over the fill, for the largest bets. */
  hatch?: boolean;
}

export function lookStyle(look: Look): CSSProperties | undefined {
  return look.fill ? ({ '--k-fill': look.fill, '--k-ink': look.ink ?? 'var(--act-call-ink)' } as CSSProperties) : undefined;
}

/** A small square in the action's color. */
export function Dot({ look }: { look: Look }) {
  return <i className="of-dot of-k" aria-hidden="true" data-kind={look.kind} data-hatch={look.hatch ? '' : undefined} style={lookStyle(look)} />;
}

export interface BarPart {
  key: string;
  pct: number;
  look: Look;
}

/** One rounded bar split by action. Decorative: the numbers are always in text next to it. */
export function Bar({ parts, share = false }: { parts: readonly BarPart[]; share?: boolean }) {
  return (
    <span className={share ? 'of-bar-track of-share' : 'of-bar-track'} aria-hidden="true">
      {parts
        .filter((part) => part.pct > 0.5)
        .map((part) => (
          <i
            key={part.key}
            className="of-bar-fill of-k"
            data-kind={part.look.kind}
            data-hatch={part.look.hatch ? '' : undefined}
            style={{ ...lookStyle(part.look), flexBasis: `${part.pct}%` }}
          />
        ))}
    </span>
  );
}

interface SectionProps {
  title: string;
  /** The name of the region for a screen reader. Defaults to the title. */
  name?: string;
  area: 'actions' | 'hand' | 'types';
  /** At the right end of the heading row. */
  head?: ReactNode;
  live?: boolean;
  children: ReactNode;
}

/** One block of the right panel: a heading row, then its content, with a visible boundary. */
export function Section({ title, name = title, area, head, live, children }: SectionProps) {
  return (
    <section aria-label={name} aria-live={live ? 'polite' : undefined} className="of-sec" data-area={area}>
      <div className="of-sec-head">
        <h3 className="of-sec-h">{title}</h3>
        {head}
      </div>
      {children}
    </section>
  );
}

/** The right panel. On a wide window its sections sit in two columns. */
export function SidePanel({ label, wide = false, dimmed = false, children }: { label: string; wide?: boolean; /** A new flop is on its way: the panel stays, faded and out of reach. */ dimmed?: boolean; children: ReactNode }) {
  return (
    <section aria-label={label} className="of-panel of-side" data-dimmed={dimmed || undefined} inert={dimmed}>
      <div className="of-side-body" data-wide={wide || undefined}>
        {children}
      </div>
    </section>
  );
}

export interface ActionRow {
  key: string;
  /** The full name with its size: "Raise 2.5bb", "Bet 33% (1.8bb)". */
  name: string;
  pct: number;
  look: Look;
  /** The value text after the percent, such as an EV. */
  extra?: ReactNode;
}

/** The share of each action for one hand: swatch, full name, bar, percent. Same order as the tiles. */
export function ActionRows({ rows }: { rows: readonly ActionRow[] }) {
  return (
    <ul className="of-rows">
      {rows.map((row) => (
        <li key={row.key} data-zero={row.pct < 0.5 ? '' : undefined}>
          <Dot look={row.look} />
          <span className="of-row-name">{row.name}</span>
          <Bar parts={[{ key: row.key, pct: row.pct, look: row.look }]} />
          <b>{formatShare(row.pct)}</b>
          <span className="of-ev">{row.extra}</span>
        </li>
      ))}
    </ul>
  );
}

interface TypeRowProps {
  label: string;
  /** Small text after the label, such as the share of the range the type is. */
  note?: ReactNode;
  title?: string;
  parts: readonly BarPart[];
  /** The action most hands of the type take, named as the tiles name it, and its share. */
  top: { name: string; pct: number; look: Look };
  selected?: boolean;
  onPress?: () => void;
}

/** A row of the By hand type block: the type, a bar of its actions, and the main action with its share. */
export function TypeRow({ label, note, title, parts, top, selected, onPress }: TypeRowProps) {
  const body = (
    <>
      <span className="of-type-label">
        {label}
        {note}
      </span>
      <Bar parts={parts} />
      <span className="of-type-top">
        <Dot look={top.look} />
        <span className="of-type-act">{top.name}</span>
        <b>
          <span className="sr-only">: </span>
          {formatShare(top.pct)}
        </b>
      </span>
    </>
  );
  if (!onPress) {
    return (
      <li className="of-type of-type-static" title={title}>
        {body}
      </li>
    );
  }
  return (
    <li>
      <button type="button" className="of-type focus-ring" aria-pressed={selected} title={title} onClick={onPress}>
        {body}
      </button>
    </li>
  );
}
