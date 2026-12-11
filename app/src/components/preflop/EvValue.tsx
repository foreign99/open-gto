import { EV_NOTE, formatEv, spokenEv, type EvDecimals } from '../../lib/ev-view';

/** One EV, printed short ("+0.42bb") and spoken in full ("EV plus 0.42 big blinds"). */
export function EvValue({ value, decimals }: { value: number; decimals: EvDecimals }) {
  return (
    <span className="ev-value">
      <span aria-hidden="true">EV {formatEv(value, decimals)}</span>
      <span className="sr-only">EV {spokenEv(value, decimals)}</span>
    </span>
  );
}

/** The one explanatory line that goes with every EV figure in a hand detail. */
export function EvNote() {
  return <p className="ev-note">{EV_NOTE}</p>;
}
