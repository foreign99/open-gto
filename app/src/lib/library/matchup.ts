import { seatTitle } from '../postflop';

/**
 * The raiser's seat by its usual name, "Under the gun" for the seat that acts first. The charts
 * and the hand builder use the same name, so Explore does not invent a second one.
 */
export function raiserTitle(matchup: string): string {
  return seatTitle(matchup.split('-vs-')[0]);
}

/** "Button raised, big blind called". */
export function matchupLine(matchup: string): string {
  return `${raiserTitle(matchup)} raised, big blind called`;
}
