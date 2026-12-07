import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  RiverSolveCompleteEvent,
  RiverSolveRequest,
  SolverProgressEvent,
  WorkerInboundMessage,
  WorkerOutboundMessage,
} from './solver-types';
import { detectSolverEnvironment } from './useSolverSpike';

export interface UseRiverSolverResult {
  solving: boolean;
  progress: SolverProgressEvent | null;
  result: RiverSolveCompleteEvent | null;
  error: string | null;
  solveRiver: (request: RiverSolveRequest) => void;
  cancel: () => void;
  reset: () => void;
}

export function useRiverSolver(): UseRiverSolverResult {
  const [env] = useState(() => detectSolverEnvironment());
  const [solving, setSolving] = useState(false);
  const [progress, setProgress] = useState<SolverProgressEvent | null>(null);
  const [result, setResult] = useState<RiverSolveCompleteEvent | null>(null);
  const [error, setError] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const activeRunIdRef = useRef<string | null>(null);

  const ensureWorker = useCallback(() => {
    if (workerRef.current) return workerRef.current;
    const worker = new Worker(new URL('./solver.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.addEventListener('message', (event: MessageEvent<WorkerOutboundMessage>) => {
      const msg = event.data;
      if (msg.type === 'ready') return;
      if (msg.runId !== activeRunIdRef.current) return;

      if (msg.type === 'progress') {
        setProgress(msg);
      } else if (msg.type === 'river-complete') {
        setSolving(false);
        setProgress(null);
        setResult(msg);
        activeRunIdRef.current = null;
      } else if (msg.type === 'error') {
        setSolving(false);
        setProgress(null);
        setError(msg.message);
        activeRunIdRef.current = null;
      }
    });

    worker.addEventListener('error', (err) => {
      setSolving(false);
      setProgress(null);
      setError(err.message || 'River solver worker error.');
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

  const solveRiver = useCallback(
    (request: RiverSolveRequest) => {
      const worker = ensureWorker();
      const runId = `river-${Date.now()}`;
      activeRunIdRef.current = runId;
      setSolving(true);
      setProgress(null);
      setResult(null);
      setError(null);

      const cmd: WorkerInboundMessage = {
        type: 'solve-river',
        runId,
        request,
        preferMultiThread: env.crossOriginIsolated,
        use16Bit: env.isLikelyMobile,
        memoryBudgetMb: env.recommendedBudgetMb,
      };
      worker.postMessage(cmd);
    },
    [ensureWorker, env.crossOriginIsolated, env.isLikelyMobile, env.recommendedBudgetMb],
  );

  const cancel = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    activeRunIdRef.current = null;
    setSolving(false);
    setProgress(null);
  }, []);

  const reset = useCallback(() => {
    activeRunIdRef.current = null;
    setSolving(false);
    setProgress(null);
    setResult(null);
    setError(null);
  }, []);

  return { solving, progress, result, error, solveRiver, cancel, reset };
}
