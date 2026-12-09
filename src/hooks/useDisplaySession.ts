import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { supabase } from '@/integrations/supabase/client';
import { parseProgram } from '@/lib/workoutProgram';
import { createLiveTuneQueue, type TuneChange } from '@/lib/liveTuneQueue';
import { applyTuneChange, type TuneField } from '@/lib/liveTune';
import { buildTimeline, planCommand, resolvePosition, type ClockState, type DisplayStatus, type Intent } from '@/lib/workoutTimeline';

export interface DisplaySession {
  id: string;
  title: string;
  status: DisplayStatus;
  segment_index: number;
  elapsed_ms: number;
  anchor_at: string | null;
  sound: boolean;
  seq: number;
  content: unknown;
  template_id: string;
  schedule_id: string | null;
  owner_id: string;
  version: number;
  class_name: string | null;
  class_start: string | null;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
  display_seen_at: string | null;
}
interface Snapshot { session: DisplaySession; offsetMs: number }
interface Payload { server_now: string; session?: DisplaySession; unchanged?: boolean; display_seen_at?: string | null; stale?: boolean }

const keyOf = (id: string | undefined) => ['display-session', id] as const;

/** Server clock minus this device's clock, measured at the middle of the request. Small wobbles are ignored so the timer never visibly jumps. */
function nextOffset(serverNow: string, sentAt: number, previous?: number) {
  const measured = Date.parse(serverNow) - (sentAt + Date.now()) / 2;
  return previous != null && Math.abs(measured - previous) < 250 ? previous : measured;
}

const clockOf = (session: DisplaySession): ClockState => ({
  status: session.status, index: session.segment_index, elapsedMs: session.elapsed_ms,
  anchorAt: session.anchor_at ? Date.parse(session.anchor_at) : null,
});

/**
 * One display session, shared by the Studio Display and the phone remote.
 * The server row is the source of truth; live updates only ring a bell, and a timer re-checks in case a ring is missed.
 * The clock itself is derived locally, so it keeps running through a dropped connection.
 */
export function useDisplaySession(sessionId: string | undefined) {
  const queryClient = useQueryClient();
  const online = useOnlineStatus();
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [tuneChanges, setTuneChanges] = useState<TuneChange[]>([]);

  const adopt = useCallback((payload: Payload, sentAt: number): Snapshot | undefined => {
    const current = queryClient.getQueryData<Snapshot>(keyOf(sessionId));
    const offsetMs = nextOffset(payload.server_now, sentAt, current?.offsetMs);
    if (payload.unchanged || !payload.session) {
      return current ? { session: { ...current.session, display_seen_at: payload.display_seen_at ?? current.session.display_seen_at }, offsetMs } : undefined;
    }
    // A slow reply must never overwrite a newer state that arrived while it was in flight.
    if (current && current.session.seq > payload.session.seq) return current;
    return { session: payload.session, offsetMs };
  }, [queryClient, sessionId]);

  const query = useQuery({
    queryKey: keyOf(sessionId),
    enabled: Boolean(sessionId),
    retry: 1,
    refetchIntervalInBackground: true,
    refetchInterval: current => (current.state.data?.session.status === 'ended' ? false : live ? 15_000 : 4_000),
    queryFn: async (): Promise<Snapshot> => {
      if (!sessionId) throw new Error('A display session is required.');
      const known = queryClient.getQueryData<Snapshot>(keyOf(sessionId))?.session.seq;
      const sentAt = Date.now();
      const { data, error } = await supabase.rpc('get_display_session', { _session_id: sessionId, _known_seq: known });
      if (error) throw error;
      const snapshot = adopt(data as unknown as Payload, sentAt);
      if (!snapshot) throw new Error('This display session could not be loaded.');
      return snapshot;
    },
  });

  // Live ring: a data-free event on a private topic only this session's staff may join.
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let joinedBefore = false;
    const refresh = () => void queryClient.invalidateQueries({ queryKey: keyOf(sessionId) });
    const channel = supabase
      .channel(`display:${sessionId}`, { config: { private: true } })
      .on('broadcast', { event: 'changed' }, ({ payload }) => {
        const current = queryClient.getQueryData<Snapshot>(keyOf(sessionId));
        if (!current || Number(payload?.seq) > current.session.seq) refresh();
      });
    void supabase.realtime.setAuth().then(() => {
      if (cancelled) return;
      channel.subscribe(status => {
        const joined = status === 'SUBSCRIBED';
        setLive(joined);
        // Rings sent while disconnected are not replayed, so a rejoin always re-reads the full state.
        if (joined && joinedBefore) refresh();
        if (joined) joinedBefore = true;
      });
    });
    return () => { cancelled = true; setLive(false); void supabase.removeChannel(channel); };
  }, [sessionId, queryClient]);

  const session = useMemo(() => {
    const saved = query.data?.session;
    if (!saved || !tuneChanges.length) return saved ?? null;
    const program = parseProgram(saved.content);
    return { ...saved, content: { ...program, blocks: program.blocks.map(block => ({ ...block,
      steps: block.steps.map(step => tuneChanges.filter(change => change.stepId === step.id)
        .reduce((next, change) => applyTuneChange(next, change.field, change.value), step)),
    })) } };
  }, [query.data?.session, tuneChanges]);
  const offsetMs = query.data?.offsetMs ?? 0;
  const timeline = useMemo(() => (session ? buildTimeline(parseProgram(session.content)) : []), [session?.content]); // eslint-disable-line react-hooks/exhaustive-deps
  const clock = useMemo(() => (session ? clockOf(session) : null), [session]);

  // Re-render often enough for a smooth clock; the time shown is always recomputed from the anchor, never counted down.
  const running = session?.status === 'running';
  useEffect(() => {
    const timer = window.setInterval(() => setTick(value => value + 1), running ? 100 : 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const serverNow = useCallback(() => Date.now() + offsetMs, [offsetMs]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `tick` drives the clock
  const position = useMemo(() => (clock ? resolvePosition(timeline, clock, serverNow()) : null), [clock, timeline, serverNow, tick]);

  const call = useCallback(async (request: (seq: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>, action: string) => {
    const current = queryClient.getQueryData<Snapshot>(keyOf(sessionId));
    if (!current || pending.current) return false;
    if (!navigator.onLine) {
      toast.error('You are offline, so that was not sent. Controls work again when the connection is back.');
      return false;
    }
    pending.current = true;
    setBusy(true);
    setPendingAction(action);
    try {
      const sentAt = Date.now();
      const { data, error } = await request(current.session.seq);
      if (error) throw new Error(error.message);
      const payload = data as Payload;
      const snapshot = adopt(payload, sentAt);
      if (snapshot) queryClient.setQueryData(keyOf(sessionId), snapshot);
      if (snapshot?.session.status === 'ended') {
        void queryClient.invalidateQueries({ queryKey: ['display-active-links'] });
        void queryClient.invalidateQueries({ queryKey: ['display-active'] });
      }
      if (payload.stale) toast.info(payload.session?.status === 'ended' ? 'This session has already ended.' : 'The session changed on another device. Showing the latest.');
      return !payload.stale;
    } catch (error) {
      toast.error(`Not sent: ${(error as Error).message}`);
      return false;
    } finally {
      setBusy(false);
      pending.current = false;
      setPendingAction(null);
    }
  }, [adopt, queryClient, sessionId]);

  /** Start/pause, next, previous, repeat, skip, jump or end, planned from what this device currently shows. */
  const run = useCallback((intent: Intent) => {
    const current = queryClient.getQueryData<Snapshot>(keyOf(sessionId));
    if (!current || !sessionId) return Promise.resolve(false);
    const plan = planCommand(buildTimeline(parseProgram(current.session.content)), clockOf(current.session), Date.now() + current.offsetMs, intent);
    if (!plan) return Promise.resolve(false);
    return call(seq => supabase.rpc('display_command', { _session_id: sessionId, _seq: seq, _command: plan.command, _index: plan.index, _elapsed_ms: plan.elapsedMs }), typeof intent === 'string' ? intent : 'goto');
  }, [call, queryClient, sessionId]);

  const setSound = useCallback((on: boolean) =>
    sessionId ? call(seq => supabase.rpc('display_command', { _session_id: sessionId, _seq: seq, _command: on ? 'sound_on' : 'sound_off' }), 'sound') : Promise.resolve(false), [call, sessionId]);

  /** Live coaching change for this session only: new wording for one step. Timing is untouched. */
  const overrideStep = useCallback((stepId: string, name: string, dose: string, cues: string[]) =>
    sessionId ? call(seq => supabase.rpc('display_override_step', { _session_id: sessionId, _seq: seq, _step_id: stepId, _name: name, _dose: dose, _cues: cues }), 'override') : Promise.resolve(false), [call, sessionId]);

  /** Live switch for one ladder: self-paced (one countdown) or coach-led (round by round). Restarts that movement; the published version is untouched. */
  const setPacing = useCallback((stepId: string, capSeconds: number | null) => {
    const current = queryClient.getQueryData<Snapshot>(keyOf(sessionId));
    if (!current || !sessionId) return Promise.resolve(false);
    const program = parseProgram(current.session.content);
    const next = { ...program, blocks: program.blocks.map(block => ({ ...block, steps: block.steps.map(step => (step.id === stepId ? { ...step, capSeconds } : step)) })) };
    const index = Math.max(0, buildTimeline(next).findIndex(segment => segment.stepId === stepId && segment.kind === 'work'));
    return call(seq => supabase.rpc('display_set_pacing', { _session_id: sessionId, _seq: seq, _step_id: stepId, _cap_seconds: capSeconds, _index: index }), 'pacing');
  }, [call, queryClient, sessionId]);

  /** Live +/- for one step (time cap, rounds or sets) on the session copy only. The clock keeps running where it is. */
  const tuneQueue = useMemo(() => createLiveTuneQueue(change =>
    sessionId ? call(seq => supabase.rpc('display_tune_step', { _session_id: sessionId, _seq: seq, _step_id: change.stepId, _field: change.field, _value: change.value }), `tune-${change.field}`) : Promise.resolve(false),
  setTuneChanges), [call, sessionId]);
  useEffect(() => () => tuneQueue.dispose(), [tuneQueue]);
  const tuneStep = useCallback((stepId: string, field: TuneField, value: number) => {
    if (!navigator.onLine || (pending.current && !pendingAction?.startsWith('tune-'))) return;
    tuneQueue.enqueue({ stepId, field, value });
  }, [tuneQueue, pendingAction]);

  return {
    session, timeline, position, live, busy: busy || tuneChanges.length > 0, pendingAction, serverNow, run, setSound, overrideStep, setPacing, tuneStep,
    isLoading: query.isLoading,
    /** Set only when the session cannot be shown at all (no access, or it does not exist). */
    error: query.data ? null : (query.error as Error | null),
    /** No connection, or the last re-check failed. The clock keeps running either way. */
    offline: !online || (Boolean(query.data) && query.isError),
  };
}
