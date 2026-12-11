import type { SpotKind } from '../../lib/spot-modes';
import { SpotTypeLinks } from '../vsraise/SpotTypeLinks';

/**
 * The mode switch, in the same place in every Practise mode. The table size is the first
 * control inside the setup box (as it is in the Learn side card), so the page below this never moves.
 */
export function PractiseHeadTools({ current }: { current: Extract<SpotKind, 'opening' | 'raise'> }) {
  return (
    <div className="practise-head-tools">
      <SpotTypeLinks base="/practise" current={current} />
    </div>
  );
}
