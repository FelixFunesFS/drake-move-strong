import type { TuneField } from './liveTune';

export interface TuneChange { stepId: string; field: TuneField; value: number }

/** Serialize seq-guarded writes while retaining every tap's latest visible target. */
export function createLiveTuneQueue(send: (change: TuneChange) => Promise<boolean>, changed: (changes: TuneChange[]) => void) {
  let queue: TuneChange[] = [];
  let active = false;
  let disposed = false;
  const notify = () => { if (!disposed) changed([...queue]); };
  const drain = async () => {
    if (active || disposed) return;
    active = true;
    try {
      while (queue.length && !disposed) {
        const next = queue[0];
        const saved = await send(next).catch(() => false);
        if (!saved) { queue = []; break; }
        queue.shift();
        notify();
      }
    } finally { active = false; notify(); }
  };
  return {
    enqueue(change: TuneChange) {
      if (disposed) return;
      const last = queue[queue.length - 1];
      // Never replace the request already sent; coalesce only trailing targets.
      if (queue.length > 1 && last.stepId === change.stepId && last.field === change.field) queue[queue.length - 1] = change;
      else queue.push(change);
      notify();
      void drain();
    },
    dispose() { disposed = true; queue = []; },
  };
}