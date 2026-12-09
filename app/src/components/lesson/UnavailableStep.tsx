interface UnavailableStepProps {
  kind: string;
  onSkip: () => void;
}

/**
 * Shown in place of a step whose kind has no widget. A production build cannot reach it: the
 * release gate keeps such lessons out. In development it names the kind, so the author sees
 * what is missing. Skipping is always offered, so nobody is stuck.
 */
export function UnavailableStep({ kind, onSkip }: UnavailableStepProps) {
  return (
    <div className="lesson-controls lesson-unavailable" role="note">
      <p className="lesson-unavailable-title">This step is not available yet.</p>
      {import.meta.env.DEV && (
        <p className="lesson-unavailable-detail">
          Development note: the kind <code>{kind}</code> has no widget in the lesson registry.
        </p>
      )}
      <button type="button" className="btn-quiet focus-ring lesson-btn" onClick={onSkip}>
        Skip this step
      </button>
    </div>
  );
}
