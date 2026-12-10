import type { GameType, StackDepthBb, TableFormat } from './preflop.types.ts';

export type FlopTextureGroup =
  | 'ace-high-dry'
  | 'broadway'
  | 'low-connected'
  | 'paired'
  | 'monotone'
  | 'two-tone';

export interface CatalogFlop {
  board: string;
  texture: FlopTextureGroup;
  label: string;
}

export interface CatalogFormation {
  id: string;
  label: string;
  gameType: GameType;
  formats: TableFormat[];
  stackBb: StackDepthBb;
  potType: 'SRP' | '3BP';
  oopSeat: string;
  ipSeat: string;
  startingPot: number;
  effectiveStack: number;
  rakeRate: number;
  rakeCap: number;
  anteBb: number;
  oopRange: string;
  ipRange: string;
  flopBetSizes: string;
  flopRaiseSizes: string;
  turnBetSizes: string;
  turnRaiseSizes: string;
  riverBetSizes: string;
  riverRaiseSizes: string;
}

export interface ManifestSpotEntry {
  spotKey: string;
  formationId: string;
  flop: string;
  texture: FlopTextureGroup;
  flopPath: string;
  turnBasePath: string;
  exploitabilityPct: number;
  maxRoundingDriftPct: number;
  flopBytesRaw: number;
  flopBytesBr: number;
  turnChunkCount: number;
  turnBytesBrTotal: number;
  solvedAt: string;
}

export interface PostflopManifest {
  version: 1;
  generatedAt: string;
  formations: Array<
    Pick<
      CatalogFormation,
      | 'id'
      | 'label'
      | 'gameType'
      | 'formats'
      | 'stackBb'
      | 'potType'
      | 'oopSeat'
      | 'ipSeat'
      | 'startingPot'
      | 'effectiveStack'
      | 'rakeRate'
      | 'rakeCap'
      | 'anteBb'
      | 'riverBetSizes'
      | 'riverRaiseSizes'
    >
  >;
  spots: ManifestSpotEntry[];
}

export type PostflopActionKind = 'Fold' | 'Check' | 'Call' | 'Bet' | 'Raise' | 'AllIn';

export interface DecodedNodeAction {
  kind: PostflopActionKind;
  amount: number;
  potPct: number;
  aggFreqPct: number;
  childNodeIdx: number;
  label: string;
}

export interface DecodedDecisionNode {
  type: 'decision';
  actingPlayer: 'oop' | 'ip';
  pot: number;
  remainingStack: number;
  reachFreqPct: number;
  actions: DecodedNodeAction[];
  /** Length = actingHandCount * actions.length, in steps of `strategyStepPct` (each row sums to 100%). */
  strategies: Uint8Array;
  /** Length = actingHandCount, quantized 0..255 reaching weights. */
  actingWeights: Uint8Array;
  /** Percent per strategy step: 5 for OGTO v1 (rows sum to 20), 1 for v2 (rows sum to 100). Missing means 5. */
  strategyStepPct?: number;
}

export interface DecodedChanceNode {
  type: 'chance';
  pot: number;
  remainingStack: number;
  reachFreqPct: number;
  lineId: string;
  hasTurnChunks: boolean;
  oopWeights: Uint8Array;
  ipWeights: Uint8Array;
}

export interface DecodedTurnLeafNode {
  type: 'turn-leaf';
  pot: number;
  remainingStack: number;
  reachFreqPct: number;
  oopWeights: Uint8Array;
  ipWeights: Uint8Array;
}

export interface DecodedTerminalNode {
  type: 'terminal';
  pot: number;
  remainingStack: number;
  reachFreqPct: number;
}

export type DecodedChunkNode =
  | DecodedDecisionNode
  | DecodedChanceNode
  | DecodedTurnLeafNode
  | DecodedTerminalNode;

export interface DecodedPostflopChunk {
  version: number;
  street: 'flop' | 'turn';
  board: number[];
  startingPot: number;
  effectiveStack: number;
  exploitabilityPct: number;
  is16BitSolved: boolean;
  oopCombos: Uint16Array;
  ipCombos: Uint16Array;
  /** Flop only: maps any card 0..51 to canonical turn card (255 = dead). */
  turnIsoCard: Uint8Array | null;
  /** Flop only: 52 x 4 suit permutation map from requested card suits -> canonical suits. */
  turnSuitPerm: Uint8Array | null;
  nodes: DecodedChunkNode[];
}
