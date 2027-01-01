/// <reference lib="webworker" />
/**
 * Long runs off the main thread. The page can terminate this worker at any time
 * (Stop); a run also stops itself when its time budget is spent and reports
 * itself incomplete — never as a result.
 */
import { buffered, DEFAULT_RANDOM } from '../rng';
import { cpsRun, measureSharing, tradeoff } from './experiments';

export type WorkerRequest =
  | { type: 'sharing'; P: number; k: number; trials: number; budgetMs: number }
  | { type: 'cps'; m: number; S: number; x: number; trials: number; budgetMs: number }
  | { type: 'tradeoff'; n: number; m: number; P: number; p: string; deployments: number; xs: number[]; budgetMs: number };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  const start = performance.now();
  const stop = () => performance.now() - start > req.budgetMs;
  const random = buffered(DEFAULT_RANDOM);
  try {
    const result =
      req.type === 'sharing'
        ? measureSharing(req, random, stop)
        : req.type === 'cps'
          ? cpsRun(req, random, stop)
          : tradeoff({ ...req, p: BigInt(req.p) }, random, stop);
    self.postMessage({ type: 'done', result, ms: Math.round(performance.now() - start) });
  } catch (error) {
    self.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
