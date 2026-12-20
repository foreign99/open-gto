import { useRef, useState } from 'react';
import { FEEDBACK_URL } from '../lib/brand';
import { Modal } from './explore/Modal';
import '../styles/explore.css';

/** Puts the text on the clipboard. Where the clipboard API is missing or refused, selects the text so Ctrl C works. */
async function copyText(text: string, field: HTMLTextAreaElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (!field) return false;
    field.focus();
    field.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    }
  }
}

/**
 * "Report this chart": a quiet button that opens a dialog with a ready-made report of the exact
 * spot. Nothing is sent anywhere; the visitor copies the text and pastes it on Discord.
 */
export function ChartReport({ buildReport }: { buildReport: () => string }) {
  const [report, setReport] = useState<string | null>(null);
  const [copied, setCopied] = useState<'idle' | 'done' | 'selected'>('idle');
  const field = useRef<HTMLTextAreaElement | null>(null);

  const close = () => {
    setReport(null);
    setCopied('idle');
  };
  const copy = async () => {
    if (report === null) return;
    setCopied((await copyText(report, field.current)) ? 'done' : 'selected');
  };

  return (
    <>
      <button type="button" className="pf-report-button focus-ring" aria-label="Report this chart" onClick={() => setReport(buildReport())}>
        Report
      </button>
      <Modal open={report !== null} onClose={close} title="Report this chart">
        {report !== null && (
          <div className="report-body">
            <p>Copy this, then paste it in the chart-reports channel on Discord.</p>
            <textarea
              ref={field}
              className="report-text focus-ring"
              aria-label="Report text"
              readOnly
              rows={7}
              defaultValue={report}
              onFocus={(event) => event.currentTarget.select()}
            />
            <div className="report-actions">
              <button type="button" className="practise-btn btn-metal focus-ring px-4" onClick={copy}>
                Copy report
              </button>
              <a
                className="practise-btn btn-quiet focus-ring px-4"
                href={FEEDBACK_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open Discord
              </a>
              <span className="report-status" role="status">
                {copied === 'done' ? 'Copied' : copied === 'selected' ? 'Selected. Press Ctrl C to copy.' : ''}
              </span>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
