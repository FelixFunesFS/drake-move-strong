import { describe, expect, it } from 'vitest';
import { createLiveTuneQueue, type TuneChange } from '../src/lib/liveTuneQueue';

const turn = () => new Promise(resolve => setTimeout(resolve, 0));
const change = (value: number): TuneChange => ({ stepId: 'emom', field: 'rounds', value });

describe('live tune queue', () => {
  it('shows all three rapid interval taps immediately and saves their final target in order', async () => {
    const sent: number[] = [];
    let finish: ((ok: boolean) => void) | undefined;
    let visible: TuneChange[] = [];
    const queue = createLiveTuneQueue(async item => {
      sent.push(item.value);
      if (sent.length === 1) return new Promise<boolean>(resolve => { finish = resolve; });
      return true;
    }, items => { visible = items; });
    queue.enqueue(change(4)); queue.enqueue(change(5)); queue.enqueue(change(6));
    expect(visible.at(-1)?.value).toBe(6);
    expect(sent).toEqual([4]);
    finish?.(true); await turn();
    expect(sent).toEqual([4, 6]);
    expect(visible).toEqual([]);
  });
  it('rolls back unsaved adjustments on failure without sending later taps', async () => {
    let finish: ((ok: boolean) => void) | undefined;
    const sent: number[] = [];
    let visible: TuneChange[] = [];
    const queue = createLiveTuneQueue(item => {
      sent.push(item.value);
      return new Promise<boolean>(resolve => { finish = resolve; });
    }, items => { visible = items; });
    queue.enqueue(change(4)); queue.enqueue(change(5));
    finish?.(false); await turn();
    expect(sent).toEqual([4]); expect(visible).toEqual([]);
  });
  it('keeps different fields ordered and allows repeated adjustments after a completed save', async () => {
    const sent: TuneChange[] = [];
    const queue = createLiveTuneQueue(async item => { sent.push(item); return true; }, () => undefined);
    queue.enqueue(change(4)); queue.enqueue({ stepId: 'ladder', field: 'capSeconds', value: 660 });
    await turn(); queue.enqueue(change(5)); await turn();
    expect(sent).toEqual([change(4), { stepId: 'ladder', field: 'capSeconds', value: 660 }, change(5)]);
  });
  it('does not send queued changes after leaving the session', async () => {
    let finish: ((ok: boolean) => void) | undefined;
    const sent: number[] = [];
    const queue = createLiveTuneQueue(item => {
      sent.push(item.value); return new Promise<boolean>(resolve => { finish = resolve; });
    }, () => undefined);
    queue.enqueue(change(4)); queue.enqueue(change(5)); queue.dispose(); finish?.(true);
    await turn(); expect(sent).toEqual([4]);
  });
});