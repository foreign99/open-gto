import { describePotLine, seatTitle, seatWords } from '../postflop';

export type PotType = 'SRP' | '3BP' | '4BP';

export const POT_TYPES: readonly PotType[] = ['SRP', '3BP', '4BP'];

/** The pot kinds by their plain names, as the pot picker shows them. */
export const POT_KIND_NAMES: Record<PotType, string> = {
  SRP: 'Single-raised',
  '3BP': 'Three-bet',
  '4BP': 'Four-bet',
};

/** The two players of a heads-up pot: who raised first and the player who faced the raise. */
export interface Pot {
  id: string;
  potType: PotType;
  opener: string;
  other: string;
}

export function isPotType(value: unknown): value is PotType {
  return value === 'SRP' || value === '3BP' || value === '4BP';
}

/** The pot type a match-up id suffix names: `-3bet` and `-4bet`, else a single-raised pot. */
function suffixPotType(id: string): PotType {
  if (id.endsWith('-3bet')) return '3BP';
  if (id.endsWith('-4bet')) return '4BP';
  return 'SRP';
}

/**
 * The seats of a match-up by its id: the seat before `-vs-` is the opener, the seat after it the
 * other player. A pack that is open carries both in its header, which wins (see potFromHeader).
 * `potType` comes from the manifest entry; an entry without one is read from the id suffix.
 */
export function potOf(id: string, potType?: unknown): Pot {
  const [opener, rest = 'bb'] = id.split('-vs-');
  return { id, potType: isPotType(potType) ? potType : suffixPotType(id), opener, other: rest.split('-')[0] };
}

/** The fields of a pack header's `matchup` that name the pot. Older packs have no pot type or opener. */
export interface HeaderMatchup {
  id: string;
  oop: string;
  ip: string;
  potType?: string;
  opener?: string;
}

/** The pot of an open pack: its header says who raised, and an older header falls back to the id. */
export function potFromHeader(matchup: HeaderMatchup): Pot {
  const fromId = potOf(matchup.id, matchup.potType);
  if (!matchup.opener) return fromId;
  const opener = matchup.opener.toLowerCase();
  const other = [matchup.oop, matchup.ip].map((s) => s.toLowerCase()).find((s) => s !== opener) ?? fromId.other;
  return { ...fromId, opener, other };
}

/**
 * The raiser's seat by its usual name, "Under the gun" for the seat that acts first. The charts
 * and the hand builder use the same name, so Explore does not invent a second one.
 */
export function raiserTitle(matchup: string): string {
  return seatTitle(potOf(matchup).opener);
}

/** "Button vs big blind": the opener first. */
export function potTitle(pot: Pot): string {
  return `${seatTitle(pot.opener)} vs ${seatWords(pot.other)}`;
}

/** The preflop line of a pot: "Button raised, big blind called". */
export function potLine(pot: Pot): string {
  return describePotLine(pot.potType, pot.opener, pot.other);
}

/** The preflop line of a match-up by its id and, when the manifest has it, its pot type. */
export function matchupLine(matchup: string, potType?: unknown): string {
  return potLine(potOf(matchup, potType));
}

/** True when every pot is a raise called by the big blind (version v1-1): the opener alone names the pot. */
export function usesPlainLabels(pots: readonly Pot[]): boolean {
  return pots.every((p) => p.potType === 'SRP' && p.other === 'bb');
}

/** What a pot is called on a button: the opener, or "Button vs big blind" when that is not enough. */
export function potLabel(pot: Pot, plain: boolean): string {
  return plain ? seatTitle(pot.opener) : potTitle(pot);
}

/** A pot's name in the flat Spots list, where the pot kind is not shown beside it: "Button vs big blind, three-bet". */
export function spotLabel(pot: Pot, plain: boolean): string {
  const label = potLabel(pot, plain);
  return plain || pot.potType === 'SRP' ? label : `${label}, ${POT_KIND_NAMES[pot.potType].toLowerCase()}`;
}

/** Seats in table order, first to act first. */
const TABLE_ORDER = ['utg', 'mp', 'lj', 'hj', 'co', 'btn', 'sb', 'bb'];

const seatRank = (seat: string): number => {
  const at = TABLE_ORDER.indexOf(seat);
  return at === -1 ? TABLE_ORDER.length : at;
};

/** Pots in table order: by opener, then by the other player. */
export function inTableOrder(pots: readonly Pot[]): Pot[] {
  return [...pots].sort((a, b) => seatRank(a.opener) - seatRank(b.opener) || seatRank(a.other) - seatRank(b.other));
}

/** True when some pot has a player other than the big blind facing the raise: the picker then asks who. */
export function hasOtherPlayers(pots: readonly Pot[]): boolean {
  return pots.some((p) => p.other !== 'bb');
}

/** The openers a kind has, in table order. */
export function openersOf(pots: readonly Pot[], kind: PotType): string[] {
  return [...new Set(inTableOrder(pots.filter((p) => p.potType === kind)).map((p) => p.opener))];
}

/** The other players for an opener in a kind, in table order. */
export function othersOf(pots: readonly Pot[], kind: PotType, opener: string): string[] {
  return inTableOrder(pots.filter((p) => p.potType === kind && p.opener === opener)).map((p) => p.other);
}

/** What the third group is called: the caller of a single-raised pot, the re-raiser of the others. */
export function otherGroupName(kind: PotType): string {
  return kind === 'SRP' ? 'Who called' : 'Who re-raised';
}

/** What the picker changes: any of the three choices. */
export interface PotChange {
  kind?: PotType;
  opener?: string;
  other?: string;
}

/**
 * The pot after a change. The choices that were not changed stay when that pot exists. Otherwise
 * the first pot of the kind with the chosen opener, else the first pot of the kind, in table order.
 */
export function choosePot(pots: readonly Pot[], current: Pot | undefined, change: PotChange): Pot | undefined {
  const kind = change.kind ?? current?.potType ?? 'SRP';
  const opener = change.opener ?? current?.opener;
  const other = change.other ?? current?.other;
  const ofKind = inTableOrder(pots.filter((p) => p.potType === kind));
  return (
    ofKind.find((p) => p.opener === opener && p.other === other) ??
    ofKind.find((p) => p.opener === opener) ??
    ofKind[0]
  );
}
