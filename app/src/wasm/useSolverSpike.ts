import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  SolverCompleteEvent,
  SolverMode,
  SolverProgressEvent,
  SolverSpotConfig,
  WorkerInboundMessage,
  WorkerOutboundMessage,
} from './solver-types';

export interface SolverEnvironment {
  crossOriginIsolated: boolean;
  sharedArrayBuffer: boolean;
  hardwareConcurrency: number;
  isLikelyMobile: boolean;
  recommendedBudgetMb: number;
}

export function detectSolverEnvironment(): SolverEnvironment {
  const crossOriginIsolated = Boolean(
    typeof window !== 'undefined' && window.crossOriginIsolated,
  );
  const sharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';
  const hardwareConcurrency =
    typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const isLikelyMobile =
    typeof window !== 'undefined' &&
    (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || window.innerWidth < 768);

  return {
    crossOriginIsolated,
    sharedArrayBuffer,
    hardwareConcurrency,
    isLikelyMobile,
    recommendedBudgetMb: isLikelyMobile ? 300 : 1024,
  };
}

export interface UseSolverSpikeResult {
  env: SolverEnvironment;
  engineStatus: 'idle' | 'loading' | 'ready' | 'solving' | 'error';
  activeMode: SolverMode | null;
  activeThreads: number;
  progress: SolverProgressEvent | null;
  lastResult: SolverCompleteEvent | null;
  history: SolverCompleteEvent[];
  errorMessage: string | null;
  runBenchmark: (options: {
    spot: SolverSpotConfig;
    preferMultiThread: boolean;
    use16Bit: boolean;
  }) => void;
  cancelSolve: () => void;
}

export function useSolverSpike(): UseSolverSpikeResult {
  const [env] = useState<SolverEnvironment>(() => detectSolverEnvironment());
  const [engineStatus, setEngineStatus] = useState<UseSolverSpikeResult['engineStatus']>('idle');
  const [activeMode, setActiveMode] = useState<SolverMode | null>(null);
  const [activeThreads, setActiveThreads] = useState<number>(1);
  const [progress, setProgress] = useState<SolverProgressEvent | null>(null);
  const [lastResult, setLastResult] = useState<SolverCompleteEvent | null>(null);
  const [history, setHistory] = useState<SolverCompleteEvent[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const activeRunIdRef = useRef<string | null>(null);
  const workerPrefersMtRef = useRef<boolean | null>(null);

  const spawnWorker = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
    }
    const worker = new Worker(new URL('./solver.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.addEventListener('message', (event: MessageEvent<WorkerOutboundMessage>) => {
      const msg = event.data;
      if (msg.type === 'ready') {
        setActiveMode(msg.mode);
        setActiveThreads(msg.threads);
        setEngineStatus('ready');
        return;
      }

      if (msg.runId !== activeRunIdRef.current && msg.runId !== 'probe') {
        return;
      }

      if (msg.type === 'progress') {
        setActiveMode(msg.mode);
        setActiveThreads(msg.threads);
        setProgress(msg);
        return;
      }

      if (msg.type === 'complete') {
        setActiveMode(msg.mode);
        setActiveThreads(msg.threads);
        setProgress(null);
        setLastResult(msg);
        setHistory((prev) => [msg, ...prev]);
        setEngineStatus('ready');
        activeRunIdRef.current = null;
        return;
      }

      if (msg.type === 'error') {
        setProgress(null);
        setErrorMessage(msg.message);
        setEngineStatus('error');
        activeRunIdRef.current = null;
      }
    });

    worker.addEventListener('error', (err) => {
      setProgress(null);
      setErrorMessage(err.message || 'Solver Web Worker crashed unexpectedly.');
      setEngineStatus('error');
      activeRunIdRef.current = null;
    });

    workerRef.current = worker;
    return worker;
  }, []);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const runBenchmark = useCallback(
    ({
      spot,
      preferMultiThread,
      use16Bit,
    }: {
      spot: SolverSpotConfig;
      preferMultiThread: boolean;
      use16Bit: boolean;
    }) => {
      const needsFreshWorker =
        !workerRef.current || workerPrefersMtRef.current !== preferMultiThread;
      const worker = needsFreshWorker ? spawnWorker() : workerRef.current!;
      workerPrefersMtRef.current = preferMultiThread;
      const runId = `${spot.id}-${Date.now()}`;
      activeRunIdRef.current = runId;
      setErrorMessage(null);
      setProgress(null);
      setEngineStatus('solving');

      const command: WorkerInboundMessage = {
        type: 'solve',
        runId,
        spot,
        preferMultiThread,
        use16Bit,
        memoryBudgetMb: env.recommendedBudgetMb,
      };
      worker.postMessage(command);
    },
    [env.recommendedBudgetMb, spawnWorker],
  );

  const cancelSolve = useCallback(() => {
    if (!workerRef.current) return;
    workerRef.current.terminate();
    workerRef.current = null;
    activeRunIdRef.current = null;
    setProgress(null);
    setEngineStatus('idle');
    setErrorMessage('Solve cancelled.');
  }, []);

  return {
    env,
    engineStatus,
    activeMode,
    activeThreads,
    progress,
    lastResult,
    history,
    errorMessage,
    runBenchmark,
    cancelSolve,
  };
}
