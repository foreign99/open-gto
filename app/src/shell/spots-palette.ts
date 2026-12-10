import { Layers } from 'lucide-react';
import { cardsText, orderedSpots } from '../lib/spots';
import type { PaletteAction } from './CommandPalette';
import type { RoutePath } from './routes';

/**
 * One search entry for each common spot, named by its place, hand and board ("Spot 1: A♥K♥ on
 * K♠7♦2♣"), since a spot's title gives its answer away. Loaded only when someone searches, in a
 * chunk of its own with the spots' content file.
 */
export async function spotActions(go: (path: RoutePath, param?: string) => void): Promise<PaletteAction[]> {
  return orderedSpots().map(
    (spot, index): PaletteAction => ({
      group: 'Common spots',
      label: `Spot ${index + 1}: ${cardsText(spot.hero)} on ${cardsText(spot.board)}`,
      hint: spot.street === 'turn' ? 'Turn' : 'Flop',
      Icon: Layers,
      run: () => go('/spots', spot.id),
    }),
  );
}
