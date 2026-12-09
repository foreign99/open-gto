import type { ReactNode } from 'react';

/**
 * The two places a widget can draw into. They are grid areas of the lesson body, so a widget
 * returns them side by side in a fragment and the screen lays them out: controls under the
 * text, stage beside it on a wide screen and below the controls on a phone. The document order
 * is always heading, text, instruction, controls, stage.
 */
export function StepControls({ children }: { children: ReactNode }) {
  return <div className="lesson-controls">{children}</div>;
}

export function StepStage({ children }: { children: ReactNode }) {
  return <div className="lesson-stage">{children}</div>;
}
