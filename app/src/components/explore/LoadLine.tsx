import type { Progress } from '../../lib/library/loader';

function size(bytes: number): string {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

/** Progress under the board while a flop downloads: a bar that fills, or slides while the size is unknown. */
export function LoadLine({ progress }: { progress: Progress }) {
  const known = progress.total > 0 && progress.loaded > 0;
  const percent = known ? Math.min(100, Math.round((progress.loaded / progress.total) * 100)) : 0;
  return (
    <div className="load-line">
      <span role="status">
        {known ? `Loading this flop... ${size(progress.loaded)} of ${size(progress.total)}` : 'Loading this flop...'}
      </span>
      <div
        role="progressbar"
        aria-label="Loading this flop"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={known ? percent : undefined}
        className="load-bar"
        data-indeterminate={known ? undefined : true}
      >
        <span style={known ? { width: `${percent}%` } : undefined} />
      </div>
    </div>
  );
}
