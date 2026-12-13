import { useLayoutEffect, useRef } from 'react';
import { createTable, fixtureModel, type Motion, type SetOptions, type TableHandle, type TableModel } from './table-engine';
import '../../styles/hands.css';

export interface TableMotion {
  motion: Motion;
  last?: { act: string; seat: number };
  skip?: boolean;
}

interface HandTableProps {
  model: TableModel;
  /** How to show the change that led to this model. Read once per model, then forgotten. */
  motionRef?: { current: TableMotion };
  onSeat?: (seat: number) => void;
  onHeroCard?: (slot: number) => void;
  onBoardCard?: (slot: number) => void;
  label: string;
  /** Called once the table exists, so a screen can put focus on a seat. */
  onReady?: (handle: TableHandle) => void;
}

declare global {
  interface Window {
    /** Present only in development builds, for the browser tests. */
    __handTable?: { fixture: (n: number) => void };
  }
}

/**
 * The table during entry and replay. The markup is built once by `createTable` and then updated
 * in place from the model, so seats, bets, cards and the turn ring keep their nodes and can move.
 */
export function HandTable({ model, motionRef, onSeat, onHeroCard, onBoardCard, label, onReady }: HandTableProps) {
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<TableHandle | null>(null);
  const callbacks = useRef({ onSeat, onHeroCard, onBoardCard });
  callbacks.current = { onSeat, onHeroCard, onBoardCard };
  const last = useRef('');

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const table = createTable(el, {
      onSeat: (seat) => callbacks.current.onSeat?.(seat),
      onHeroCard: (slot) => callbacks.current.onHeroCard?.(slot),
      onBoardCard: (slot) => callbacks.current.onBoardCard?.(slot),
    });
    handle.current = table;
    last.current = '';
    onReady?.(table);
    if (import.meta.env.DEV) {
      window.__handTable = {
        fixture: (n) => {
          const seats = Array.from({ length: n }, (_, i) => i + 1);
          table.set(fixtureModel(n, seats), { motion: 'none' });
        },
      };
    }
    return () => {
      table.destroy();
      handle.current = null;
      if (import.meta.env.DEV) delete window.__handTable;
    };
    // The table is made once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    const table = handle.current;
    if (!table) return;
    const motion: SetOptions = motionRef?.current ?? { motion: 'none' };
    const sig = JSON.stringify(model);
    if (sig === last.current && motion.motion === 'none') return;
    last.current = sig;
    if (motionRef) motionRef.current = { motion: 'none' };
    table.set(model, motion);
  });

  return (
    <div className="t2-wrap">
      <div ref={host} role="group" aria-label={label} data-testid="table" />
    </div>
  );
}
