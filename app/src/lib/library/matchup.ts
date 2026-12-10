import { seatTitle } from '../postflop';

/** "First seat" for the seat that acts first; the other seats by their usual names. */
export function raiserTitle(matchup: string): string {
  const seat = matchup.split('-vs-')[0];
  return seat.toLowerCase() === 'utg' ? 'First seat' : seatTitle(seat);
}

/** "Button raised, big blind called". */
export function matchupLine(matchup: string): string {
  return `${raiserTitle(matchup)} raised, big blind called`;
}
