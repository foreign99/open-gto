import type { TableFormat } from '@schema/preflop.types';
import type { SpotKind } from '../../lib/spot-modes';
import { TableSizeSwitch } from '../table/TableSizeSwitch';
import { SpotTypeLinks } from '../vsraise/SpotTypeLinks';

interface PractiseHeadToolsProps {
  current: Extract<SpotKind, 'opening' | 'raise'>;
  format: TableFormat;
  onFormat: (format: TableFormat) => void;
  /** Sizes with no charts in this mode. They stay on the switch, greyed. */
  unavailable?: readonly TableFormat[];
  /** The id of the text that says why those sizes are greyed. */
  noteId?: string;
}

/**
 * The mode switch and the table size, the same two controls in the same order in every
 * Practise mode (and in the Learn side card), so the page below them never moves.
 */
export function PractiseHeadTools({ current, format, onFormat, unavailable, noteId }: PractiseHeadToolsProps) {
  return (
    <div className="practise-head-tools">
      <SpotTypeLinks base="/practise" current={current} />
      <TableSizeSwitch
        name="practise-table-size"
        format={format}
        onChange={onFormat}
        unavailable={unavailable}
        noteId={noteId}
      />
    </div>
  );
}
