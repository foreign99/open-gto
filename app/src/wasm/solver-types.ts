import type { DecodedPostflopChunk } from '@schema/postflop.types';

export type SolverMode = 'mt' | 'st';

export interface SolverSpotConfig {
  id: string;
  label: string;
  street: 'turn' | 'river';
  description: string;
  board: string;
  oopLabel: string;
  ipLabel: string;
  oopRange: string;
  ipRange: string;
  startingPot: number;
  effectiveStack: number;
  rakeRate: number;
  rakeCap: number;
  betSizes: string;
  raiseSizes: string;
  targetExploitabilityPct: number;
  maxIterations: number;
  timeBudgetMs: number;
}

export interface RiverSolveRequest {
  board: number[];
  oopRawRange: Float32Array;
  ipRawRange: Float32Array;
  startingPot: number;
  effectiveStack: number;
  rakeRate: number;
  rakeCap: number;
  betSizes: string;
  raiseSizes: string;
  targetExploitabilityPct: number;
  maxIterations: number;
}

export interface RootActionFrequency {
  rawAction: string;
  label: string;
  potPct: number | null;
  frequencyPct: number;
}

export interface SolverProgressEvent {
  type: 'progress';
  runId: string;
  mode: SolverMode;
  threads: number;
  iteration: number;
  maxIterations: number;
  exploitabilityPct: number;
  elapsedMs: number;
  estimatedMemoryMb: number;
}

export interface SolverCompleteEvent {
  type: 'complete';
  runId: string;
  spotId: string;
  spotLabel: string;
  street: 'turn' | 'river';
  mode: SolverMode;
  threads: number;
  use16Bit: boolean;
  elapsedMs: number;
  iterations: number;
  exploitabilityPct: number;
  targetReached: boolean;
  estimatedMemoryMb: number;
  actingPlayer: string;
  rootActions: RootActionFrequency[];
}

export interface RiverSolveCompleteEvent {
  type: 'river-complete';
  runId: string;
  mode: SolverMode;
  threads: number;
  elapsedMs: number;
  iterations: number;
  exploitabilityPct: number;
  estimatedMemoryMb: number;
  chunk: DecodedPostflopChunk;
}

export interface SolverErrorEvent {
  type: 'error';
  runId: string;
  message: string;
  estimatedMemoryMb?: number;
  budgetMb?: number;
}

export interface SolverReadyEvent {
  type: 'ready';
  mode: SolverMode;
  threads: number;
  crossOriginIsolated: boolean;
}

export type WorkerOutboundMessage =
  | SolverReadyEvent
  | SolverProgressEvent
  | SolverCompleteEvent
  | RiverSolveCompleteEvent
  | SolverErrorEvent;

export interface StartSolveCommand {
  type: 'solve';
  runId: string;
  spot: SolverSpotConfig;
  preferMultiThread: boolean;
  use16Bit: boolean;
  memoryBudgetMb: number;
}

export interface StartRiverSolveCommand {
  type: 'solve-river';
  runId: string;
  request: RiverSolveRequest;
  preferMultiThread: boolean;
  use16Bit: boolean;
  memoryBudgetMb: number;
}

export interface ProbeEnvironmentCommand {
  type: 'probe';
  preferMultiThread: boolean;
}

export type WorkerInboundMessage =
  | StartSolveCommand
  | StartRiverSolveCommand
  | ProbeEnvironmentCommand;
