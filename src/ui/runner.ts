/** One long run at a time per exhibit, in a Web Worker that the page can stop. */
import type { WorkerRequest } from '../stats/trials.worker';

export interface RunHandle {
  stop(): void;
}

export function runInWorker<T>(req: WorkerRequest, onDone: (result: T, ms: number) => void, onError: (message: string) => void): RunHandle {
  const w = new Worker(new URL('../stats/trials.worker.ts', import.meta.url), { type: 'module' });
  let live = true;
  w.onmessage = (e: MessageEvent<{ type: string; result?: T; ms?: number; message?: string }>) => {
    if (!live) return;
    if (e.data.type === 'done') onDone(e.data.result as T, e.data.ms ?? 0);
    else if (e.data.type === 'error') onError(e.data.message ?? 'The run failed.');
    live = false;
    w.terminate();
  };
  w.onerror = () => {
    if (!live) return;
    live = false;
    w.terminate();
    onError('The background worker failed to start.');
  };
  w.postMessage(req);
  return {
    stop() {
      live = false;
      w.terminate();
    },
  };
}
