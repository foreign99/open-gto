import { ArrowLeft, Flame } from 'lucide-react';
import { isCorrect, type Attempt, type Grade, type SessionStatus } from '../../lib/drill';

/** The part of an answer the bar reads, so a drill with its own answer type can use it too. */
type HudAttempt = Pick<Attempt, 'attemptNo' | 'grade'>;

interface SessionHudProps {
  /** "3 of 20", or the second-look line. */
  label: string;
  /** True when the label is a plain count such as "3 of 20", which reads better after "Hand". */
  isCount: boolean;
  status: SessionStatus;
  /** Every answer given so far in this session, in order. */
  attempts: readonly HudAttempt[];
  /** True while a fresh hand (not a second look) waits for an answer: its segment is outlined. */
  isAsking: boolean;
  onLeave: () => void;
}

interface HudStats {
  accuracyPct: number;
  streak: number;
}

/** First-attempt accuracy and the run of right answers at the end, or null before any answer. */
function hudStats(attempts: readonly HudAttempt[]): HudStats | null {
  const first = attempts.filter((attempt) => attempt.attemptNo === 1);
  if (first.length === 0) return null;
  const right = first.filter((attempt) => isCorrect(attempt.grade)).length;
  let streak = 0;
  for (let i = attempts.length - 1; i >= 0 && isCorrect(attempts[i].grade); i -= 1) streak += 1;
  return { accuracyPct: Math.round((right / first.length) * 100), streak };
}

/** One segment per hand of the deal: graded ones take their grade's tone, the current one is outlined. */
function Segments({ total, grades, current }: { total: number; grades: readonly Grade[]; current: number | null }) {
  return (
    <div className="practise-segs" aria-hidden="true">
      {Array.from({ length: total }, (_, index) => (
        <i key={index} data-tone={grades[index] ?? (index === current ? 'now' : undefined)} />
      ))}
    </div>
  );
}

/** The session bar over the table: a way out, the place in the deal, and how it is going. */
export function SessionHud({ label, isCount, status, attempts, isAsking, onLeave }: SessionHudProps) {
  const grades = attempts.filter((attempt) => attempt.attemptNo === 1).map((attempt) => attempt.grade);
  const stats = hudStats(attempts);
  return (
    <div className="practise-hud panel">
      <button type="button" onClick={onLeave} aria-label="Leave this session" className="practise-leave focus-ring">
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <p className="practise-hud-count">
        {isCount && <span>Hand </span>}
        <span className="practise-hud-label">{label}</span>
      </p>
      <Segments total={status.total} grades={grades} current={isAsking ? status.done : null} />
      {stats && (
        <div className="practise-hud-stats">
          <p>
            Accuracy <b className="font-num">{stats.accuracyPct}%</b>
          </p>
          <p>
            <Flame aria-hidden="true" />
            Streak <b className="font-num">{stats.streak}</b>
          </p>
        </div>
      )}
    </div>
  );
}
