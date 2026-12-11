import type { WalkAction } from './preflop-walk';

/**
 * The colour an action is drawn in. A raise is "raise" when it opens the betting and
 * "reraise" for every raise after it (three-bet and up); the chart's own wording tells them
 * apart: "Raise to 2.5bb" opens, "Three-bet to 7.5bb" and "Re-raise to 7.5bb" do not.
 */
export type ActionKind = 'fold' | 'call' | 'raise' | 'reraise' | 'allin';

const OPENING_RAISE = /^raise[ds]? to/i;

/** The kind of a button or a summary, from its action and its text ("Raised to 2.5bb"). */
export function actionKind(action: WalkAction, text: string | null): ActionKind {
  if (action === 'raise') return OPENING_RAISE.test(text ?? '') ? 'raise' : 'reraise';
  return action;
}

/** The kind of what a seat did, from the table chip text ("raised to 2.5bb"). Null for a fold or a blind. */
export function chipKind(text: string | undefined): ActionKind | null {
  if (!text) return null;
  if (text.startsWith('re-raised')) return 'reraise';
  if (text.startsWith('raised')) return 'raise';
  if (text.startsWith('called')) return 'call';
  if (text.includes('all-in')) return 'allin';
  return null;
}
