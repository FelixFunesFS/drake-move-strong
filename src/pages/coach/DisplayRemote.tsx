import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRightLeft, FastForward, Loader2, Monitor, Pause, PencilLine, Play, RotateCcw, SkipBack, SkipForward, Square, Timer, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { WithTip } from '@/components/ui/info-tip';
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { LiveTune } from '@/components/workouts/LiveTune';
import { MovementPicker } from '@/components/workouts/MovementPicker';
import { SetTally } from '@/components/workouts/SetTally';
import { SessionNoteForm } from '@/components/workouts/SessionNoteForm';
import { SessionOutline } from '@/components/workouts/SessionOutline';
import { ComplexFlow, RoundRail } from '@/components/workouts/StudioBoard';
import { useDisplaySession } from '@/hooks/useDisplaySession';
import { formatStudioDateTime } from '@/lib/studioTime';
import { cn } from '@/lib/utils';
import { doseLabel, LIMITS, parseProgram } from '@/lib/workoutProgram';
import { formatClock, nextLabel, SEGMENT_HEADLINE, stepOutline } from '@/lib/workoutTimeline';

const shell = 'app-shell dark touch-comfort min-h-dvh w-full min-w-0 bg-background text-foreground';
const pad = 'h-auto min-h-14 min-w-0 whitespace-normal rounded-xl px-3 py-3 text-sm font-medium normal-case tracking-normal motion-reduce:transition-none';

/** Phone controller for a studio display session. */
export default function DisplayRemote() {
  const { sessionId } = useParams<{ sessionId: string }>();
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('app-shell', 'dark');
    return () => { root.classList.remove('app-shell', 'dark'); };
  }, []);
  const display = useDisplaySession(sessionId);
  const { session, position, timeline, run, busy, pendingAction, offline } = display;
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [form, setForm] = useState({ name: '', dose: '', cues: '' });

  const content = useMemo(() => (session ? parseProgram(session.content) : null), [session?.content]); // eslint-disable-line react-hooks/exhaustive-deps
  const outline = useMemo(() => stepOutline(timeline), [timeline]);
  const segment = position?.segment ?? null;
  const step = useMemo(() => content?.blocks.flatMap(block => block.steps).find(item => item.id === segment?.stepId) ?? null, [content, segment?.stepId]);

  // Easier and harder versions: the step's own easier option first, then the library's.
  const library = useQuery({
    queryKey: ['exercise-swaps', step?.exerciseId],
    enabled: Boolean(step?.exerciseId),
    staleTime: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('exercises').select('regression,progression').eq('id', step!.exerciseId!).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const swaps = useMemo(() => {
    const list = [
      { kind: 'Easier', name: step?.regression?.trim() },
      { kind: 'Easier', name: library.data?.regression?.trim() },
      { kind: 'Harder', name: library.data?.progression?.trim() },
    ].filter((item): item is { kind: string; name: string } => Boolean(item.name) && item.name!.toLowerCase() !== step?.name.toLowerCase());
    return list.filter((item, index) => list.findIndex(other => other.name.toLowerCase() === item.name.toLowerCase()) === index);
  }, [step, library.data]);
  const swap = (name: string) => { if (step) void display.overrideStep(step.id, name.slice(0, LIMITS.name), doseLabel(step), step.cues); };

  useEffect(() => {
    if (editing && step) setForm({ name: step.name, dose: doseLabel(step), cues: step.cues.join('\n') });
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps

  if (display.error) {
    return (
      <div className={cn(shell, 'flex flex-col items-center justify-center gap-4 p-8 text-center')}>
        <h1 className="font-hero text-2xl uppercase">This session is not available</h1>
        <p className="max-w-sm text-muted-foreground">It may have been started from another account, or the link is out of date.</p>
        <Button asChild variant="secondary" className="h-12"><Link to="/coach/classes">Back to classes</Link></Button>
      </div>
    );
  }
  if (!session || !position || !content) {
    return <div className={cn(shell, 'flex items-center justify-center')}><Loader2 className="h-8 w-8 animate-spin text-focal-strong" aria-label="Loading session" /></div>;
  }

  const status = session.status;
  const ended = status === 'ended';
  const running = status === 'running';
  const locked = busy || offline || ended;
  const screenOn = Boolean(session.display_seen_at) && display.serverNow() - Date.parse(session.display_seen_at ?? '') < 50_000;
  const working = segment?.kind === 'work';
  const headline = ended ? 'Session ended' : position.complete ? 'Session complete' : !segment ? session.title : working ? segment.title : SEGMENT_HEADLINE[segment.kind];
  const detail = !segment || ended ? '' : working ? [segment.side ? `${segment.side} side` : null, segment.dose, segment.load].filter(Boolean).join(' · ') : [segment.title, segment.dose].filter(Boolean).join(' · ');
  const clock = !segment ? '--:--' : position.remainingMs != null ? formatClock(position.remainingMs, true) : formatClock(position.elapsedMs);
  const stateWord = ended ? 'Ended' : status === 'ready' ? 'Ready' : status === 'paused' ? 'Paused' : position.complete ? 'Complete' : 'Running';
  const reached = segment ? outline.findIndex(item => position.index >= item.firstIndex && position.index <= item.lastIndex) + 1 : outline.length;
  const minutes = session.started_at && session.ended_at ? Math.max(1, Math.round((Date.parse(session.ended_at) - Date.parse(session.started_at)) / 60_000)) : null;

  return (
    <div className={shell}>
      <SEO title={`${session.title} · Remote`} description="Remote for the studio screen" />
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-border bg-background/95 px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur">
        <Link to="/coach/classes" aria-label="Back to classes" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-highlight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate font-hero uppercase tracking-wide">{session.title}</p>
          <p className="truncate text-xs text-muted-foreground">{session.class_name ?? 'Practice run'} · version {session.version}</p>
        </div>
        <p role="status" className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', offline ? 'bg-warning text-warning-foreground' : 'bg-secondary text-secondary-foreground')}>
          {offline ? <WifiOff className="h-3.5 w-3.5" aria-hidden /> : <Wifi className="h-3.5 w-3.5" aria-hidden />}{offline ? 'Offline' : 'Connected'}
        </p>
      </header>

      <main className="mx-auto w-full max-w-xl space-y-5 p-3 sm:p-5 pb-[calc(3rem+env(safe-area-inset-bottom))]">
        {offline && !ended && (
          <p role="alert" className="rounded-xl border border-warning/50 bg-warning/10 p-3 text-sm">
            You are offline, so the buttons are paused. The studio screen keeps its timer running. Controls return when your connection does.
          </p>
        )}

        <section className="rounded-3xl bg-surface-1 p-5 text-center shadow-[0_20px_60px_-30px_rgba(0,0,0,0.9)]" aria-live="polite">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[0.14em]">
            <span className="truncate text-focal-strong">{segment && !ended ? segment.blockTitle : 'Studio session'}</span>
            <span className={cn('rounded-full px-2.5 py-1', running && !position.complete ? 'bg-accent text-accent-foreground' : 'bg-secondary text-secondary-foreground')}>{stateWord}</span>
          </div>
          <h1 className="mt-4 break-words font-hero text-3xl uppercase leading-tight">{headline}</h1>
          {segment && !ended && segment.kind !== 'rest' && segment.parts.length > 0 && <div className="mt-2"><ComplexFlow parts={segment.parts} variant="phone" /></div>}
          {detail && <p className="mt-1 text-muted-foreground">{detail}</p>}
          {segment?.selfPaced && !ended && <p className="mt-1 text-sm text-muted-foreground">Self-paced · one countdown for the whole block</p>}
          {segment?.round && !ended && <p className="mt-1 text-sm text-muted-foreground">
            {segment.cycle && segment.cycle.total > 1 ? `Ladder ${segment.cycle.current} of ${segment.cycle.total} · ` : ''}{segment.round.unit} {segment.round.current} of {segment.round.total}
          </p>}
          {!ended && (
            <p className={cn('mt-3 font-hero text-7xl leading-none tabular-nums', running ? 'text-focal-strong' : 'text-muted-foreground')} role="timer">{clock}</p>
          )}
          {segment?.rail && !ended && <div className="mt-4"><RoundRail rail={segment.rail} current={segment.selfPaced ? null : segment.round?.current ?? null} variant="phone" /></div>}
          {!ended && !position.complete && <p className="mt-3 break-words text-sm leading-snug text-muted-foreground">Next: {status === 'ready' ? nextLabel(timeline[0] ?? null) : nextLabel(position.next)}</p>}
          {ended && (
            <dl className="mt-4 grid grid-cols-2 gap-2 sm:gap-3 text-left text-sm">
              <div className="rounded-xl bg-surface-2 p-3"><dt className="text-muted-foreground">Length</dt><dd className="font-semibold">{minutes ? `${minutes} min` : 'Not started'}</dd></div>
              <div className="rounded-xl bg-surface-2 p-3"><dt className="text-muted-foreground">Reached</dt><dd className="font-semibold">Movement {Math.max(1, reached)} of {outline.length}</dd></div>
              <div className="col-span-2 rounded-xl bg-surface-2 p-3"><dt className="text-muted-foreground">Ended</dt><dd className="font-semibold">{session.ended_at ? formatStudioDateTime(session.ended_at) : ''}</dd></div>
            </dl>
          )}
        </section>

        {ended && (
          <section aria-label="Class note" className="rounded-3xl bg-surface-1 p-4">
            <SessionNoteForm dark sessionId={session.id} />
          </section>
        )}

        {!ended && (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)] gap-2 sm:gap-3">
              <WithTip tip="Previous segment"><Button variant="secondary" type="button" className={pad} disabled={locked} loading={pendingAction === 'previous'} onClick={() => void run('previous')} aria-label="Previous"><SkipBack aria-hidden /></Button></WithTip>
              <Button variant="secondary" type="button" disabled={locked} loading={pendingAction === 'toggle'} onClick={() => void run('toggle')}
                className={cn(pad, 'min-h-20 flex-col gap-1 bg-accent text-base font-semibold text-accent-foreground hover:bg-accent/90 active:bg-accent/90')}>
                {running ? <Pause className="h-7 w-7" aria-hidden /> : <Play className="h-7 w-7" aria-hidden />}{running ? 'Pause' : status === 'ready' ? 'Start' : 'Resume'}
              </Button>
              <WithTip tip="Next segment"><Button variant="secondary" type="button" className={pad} disabled={locked} loading={pendingAction === 'next'} onClick={() => void run('next')} aria-label="Next"><SkipForward aria-hidden /></Button></WithTip>
            </div>
            <LiveTune step={step} segment={segment} disabled={locked} pendingAction={pendingAction} onTune={(id, field, value) => void display.tuneStep(id, field, value)} />
            {swaps.length > 0 && (
              <div role="group" aria-label="Quick swap" className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Quick swap</span>
                {swaps.map(item => (
                  <Button key={item.name} type="button" variant="secondary" disabled={locked} onClick={() => swap(item.name)}
                    className="h-auto min-h-11 max-w-full whitespace-normal rounded-full px-4 py-2 text-left text-sm font-medium normal-case tracking-normal">
                    <ArrowRightLeft className="h-4 w-4 shrink-0" aria-hidden /><span className="text-muted-foreground">{item.kind}:</span> {item.name}
                  </Button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <Button variant="secondary" type="button" className={pad} disabled={locked || !segment} loading={pendingAction === 'repeat'} onClick={() => void run('repeat')}><RotateCcw className="h-5 w-5" aria-hidden />Repeat movement</Button>
              <Button variant="secondary" type="button" className={pad} disabled={locked || !segment} loading={pendingAction === 'skip'} onClick={() => void run('skip')}><FastForward className="h-5 w-5" aria-hidden />Skip movement</Button>
              <Button variant="secondary" type="button" className={pad} disabled={locked} loading={pendingAction === 'sound'} aria-pressed={session.sound} onClick={() => void display.setSound(!session.sound)}>
                {session.sound ? <Volume2 className="h-5 w-5" aria-hidden /> : <VolumeX className="h-5 w-5" aria-hidden />}{session.sound ? 'Sound on' : 'Sound off'}
              </Button>
              <Button variant="secondary" type="button" className={pad} disabled={locked || !step} onClick={() => setEditing(true)}><PencilLine className="h-5 w-5" aria-hidden />Change this step</Button>
              {step?.mode === 'ladder' && (
                <Button variant="secondary" type="button" className={cn(pad, 'col-span-2')} disabled={locked} loading={pendingAction === 'pacing'} loadingText="Switching…"
                  onClick={() => void display.setPacing(step.id, step.capSeconds ? null : 600)}>
                  <Timer className="h-5 w-5" aria-hidden />{step.capSeconds ? 'Switch to coach-led · round by round' : 'Switch to self-paced · 10 min cap'}
                </Button>
              )}
            </div>

            <p className={cn('flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm', screenOn ? 'bg-surface-2 text-muted-foreground' : 'border border-input text-muted-foreground')}>
              <Monitor className="h-4 w-4 shrink-0" aria-hidden />
              {screenOn ? 'The studio screen is showing this session.' : (
                <span>No studio screen is showing this yet. On the TV, open Workouts → Studio screen, or <Link to={`/coach/display/${session.id}?view=tv`} className="font-semibold text-focal-strong underline underline-offset-2">view the TV layout</Link>.</span>
              )}
            </p>
          </>
        )}

        <SetTally sessionId={session.id} step={ended ? null : step} segment={ended ? null : segment} ended={ended} />

        <section aria-label="Session outline" className="rounded-3xl bg-surface-1 p-4">
          <SessionOutline dark content={content} activeStepId={ended ? null : segment?.stepId} onJump={locked ? undefined : index => void run({ goto: index })} />
        </section>

        {ended ? (
          <Button asChild className="h-12 w-full" variant="secondary"><Link to="/coach/classes">Back to classes</Link></Button>
        ) : (
          <Button variant="secondary" type="button" className={cn(pad, 'w-full border border-input bg-transparent text-foreground')} disabled={busy || offline} onClick={() => setConfirmEnd(true)}>
            <Square className="h-5 w-5" aria-hidden />End session
          </Button>
        )}
      </main>

      <ConfirmDialog open={confirmEnd} onOpenChange={setConfirmEnd} destructive title="End this session?" confirmLabel="End session"
        description="The timer stops on the studio screen and the session is closed. This cannot be undone."
        busy={pendingAction === 'end'} onConfirm={async () => { if (await run('end')) setConfirmEnd(false); }} />

      <Drawer open={editing} onOpenChange={setEditing}>
        <DrawerContent className="max-h-[92dvh] text-foreground">
          <DrawerHeader className="text-left">
            <DrawerTitle>Change this step</DrawerTitle>
            <DrawerDescription>Updates the studio screen for this class only. The saved workout and the timing stay as they are.</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4 overflow-y-auto px-4">
            <div className="space-y-1.5">
              <Label htmlFor="remote-name">Movement</Label>
              <Input id="remote-name" className="h-12" value={form.name} maxLength={LIMITS.name} onChange={event => setForm(current => ({ ...current, name: event.target.value }))} />
              <Button type="button" variant="link" className="h-auto p-0" onClick={() => setPicking(true)}>Choose from the library</Button>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="remote-dose">Dose shown</Label>
              <Input id="remote-dose" className="h-12" value={form.dose} maxLength={60} onChange={event => setForm(current => ({ ...current, dose: event.target.value }))} aria-describedby="remote-dose-hint" />
              <p id="remote-dose-hint" className="text-xs text-muted-foreground">Shown under the movement name, for example 3 × 5.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="remote-cues">Cues, one per line (up to {LIMITS.cues})</Label>
              <Textarea id="remote-cues" rows={4} value={form.cues} onChange={event => setForm(current => ({ ...current, cues: event.target.value }))} />
            </div>
          </div>
          <DrawerFooter>
            <Button loading={pendingAction === 'override'} loadingText="Updating…" className="h-12" disabled={busy || !form.name.trim() || !step}
              onClick={async () => { if (!step) return; if (await display.overrideStep(step.id, form.name, form.dose, form.cues.split('\n'))) setEditing(false); }}>
              Show on the studio screen
            </Button>
            <Button variant="outline" className="h-12" onClick={() => setEditing(false)}>Keep as is</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
      <MovementPicker open={picking} onOpenChange={setPicking} title="Swap in a movement"
        onPick={(movement, customName) => setForm(current => movement
          ? { ...current, name: movement.name, cues: movement.cues.slice(0, 3).join('\n') }
          : { ...current, name: customName ?? current.name })} />
    </div>
  );
}
