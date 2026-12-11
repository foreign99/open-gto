export type SpotKind = 'opening' | 'raise' | 'library';

export interface SpotMode {
  id: SpotKind;
  /** The name on the mode switch and the page heading. */
  label: string;
  /** One line under the switch while the mode is active. */
  description: string;
}

/** The three ways to read a preflop chart, in the order of the switch. */
export const SPOT_MODES: readonly SpotMode[] = [
  { id: 'opening', label: 'First to act', description: 'What to open with when everyone before you has folded.' },
  { id: 'raise', label: 'Facing a raise', description: 'What to do when one player has raised before you.' },
  { id: 'library', label: 'Any situation', description: 'Build any preflop spot seat by seat and see the chart for it.' },
];

export function spotMode(id: SpotKind): SpotMode {
  return SPOT_MODES.find((mode) => mode.id === id) ?? SPOT_MODES[0];
}
