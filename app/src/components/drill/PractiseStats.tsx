import type { TableFormat } from '@schema/preflop.types';
import { drillSeats } from '../../lib/drill';
import { reviewForFormat, seatAccuracy, type Progress } from '../../lib/progress';

interface Totals {
  answered: number;
  correct: number;
}

/** First-attempt answers over every seat of one table size. */
function totalsFor(progress: Progress, format: TableFormat): Totals {
  return drillSeats(format).reduce<Totals>(
    (sum, seat) => {
      const { answered, correct } = seatAccuracy(progress, seat, format);
      return { answered: sum.answered + answered, correct: sum.correct + correct };
    },
    { answered: 0, correct: 0 },
  );
}

/** Three numbers at the top of the setup: how much has been practised and how it is going. */
export function PractiseStats({ progress, format }: { progress: Progress; format: TableFormat }) {
  const { answered, correct } = totalsFor(progress, format);
  const stats = [
    { label: 'Hands answered', value: String(answered) },
    { label: 'Right first time', value: answered === 0 ? 'Not yet' : `${Math.round((correct / answered) * 100)}%` },
    { label: 'Hands to review', value: String(reviewForFormat(progress, format).length) },
  ];
  return (
    <dl className="practise-stats panel">
      {stats.map((stat) => (
        <div key={stat.label} className="practise-stat">
          <dt>{stat.label}</dt>
          <dd className="font-num">{stat.value}</dd>
        </div>
      ))}
    </dl>
  );
}
