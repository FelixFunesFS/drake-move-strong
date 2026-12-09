import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Maximize, Minimize, Monitor, Pause, Play, SlidersHorizontal, Smartphone, SkipBack, SkipForward, Square, Timer, Volume2, VolumeX, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ActiveSessionLinks } from '@/components/workouts/ActiveSessionLinks';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SEO } from '@/components/SEO';
import { ComplexFlow, RoundRail } from '@/components/workouts/StudioBoard';
import { useDisplaySession } from '@/hooks/useDisplaySession';
import { supabase } from '@/integrations/supabase/client';
import { audioReady, countdownTick, segmentTone, unlockAudio } from '@/lib/displayAudio';
import { formatStudio } from '@/lib/studioTime';
import { LiveTune } from '@/components/workouts/LiveTune';
import { QuickSwaps } from '@/components/workouts/QuickSwaps';
import { SetTally } from '@/components/workouts/SetTally';
import { cn } from '@/lib/utils';
import { countSteps, parseProgram, shortDuration } from '@/lib/workoutProgram';
import { estimateSeconds, formatClock, nextLabel, SEGMENT_HEADLINE, stepOutline } from '@/lib/workoutTimeline';

/** One unit is 1% of the width of the largest 16:9 frame that fits, so type scales with the screen and never overflows it. */
const FRAME: CSSProperties = { ['--u' as string]: 'min(1vw, 1.78vh)' };
const size = (units: number, floor = '1rem'): CSSProperties => ({ fontSize: `max(${floor}, calc(var(--u) * ${units}))` });
const shell = 'app-shell dark h-[100dvh] w-full min-w-0 max-w-full overflow-hidden bg-background text-foreground';
const focusRing = 'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-drake-gold';

function useFullscreen() {
  const [active, setActive] = useState(() => Boolean(document.fullscreenElement));
  useEffect(() => {
    const onChange = () => setActive(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggle = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, []);
  return { active, toggle, supported: Boolean(document.documentElement.requestFullscreen) };
}

/** Keeps the screen awake while a session is up, where the browser allows it. Returns false when it cannot. */
function useWakeLock(active: boolean) {
  const supported = 'wakeLock' in navigator;
  useEffect(() => {
    if (!active || !supported) return;
    let lock: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    const acquire = () => {
      (navigator as unknown as { wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock.request('screen')
        .then(sentinel => { if (cancelled) void sentinel.release(); else lock = sentinel; })
        .catch(() => undefined);
    };
    const onVisible = () => { if (document.visibilityState === 'visible') acquire(); };
    acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelled = true; document.removeEventListener('visibilitychange', onVisible); void lock?.release(); };
  }, [active, supported]);
  return supported;
}

/** Waiting room for the studio TV: it opens the newest session a coach presents, without anyone typing an address. */
function Lobby() {
  const fullscreen = useFullscreen();
  useWakeLock(true);
  const waiting = useQuery({
    queryKey: ['display-lobby'],
    refetchInterval: 4000,
    refetchIntervalInBackground: true,
    queryFn: async () => {
      const { data, error } = await supabase.from('display_sessions').select('id').neq('status', 'ended').order('created_at', { ascending: false }).limit(1);
      if (error) throw error;
      return data?.[0]?.id ?? null;
    },
  });
  if (waiting.data) return <Navigate to={`/coach/display/${waiting.data}`} replace />;
  return (
    <div className={cn(shell, 'flex flex-col items-center justify-center gap-[calc(var(--u)*2)] p-8 text-center')} style={FRAME}>
      <p className="font-hero uppercase tracking-[0.3em] text-drake-gold" style={size(1.4, '0.8rem')}>Drake Fitness</p>
      <h1 className="font-hero uppercase leading-none" style={size(6, '2.25rem')}>Studio screen</h1>
      <p className="max-w-[60ch] text-white/70" style={size(1.7, '1rem')}>
        {waiting.isError ? 'Not connected. This screen keeps trying and opens the next workout by itself.' : 'Waiting for a coach to present a workout. It opens here by itself.'}
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-3">
        {fullscreen.supported && (
          <button type="button" onClick={fullscreen.toggle} className={cn('inline-flex min-h-12 items-center gap-2 rounded-xl bg-white/10 px-5 font-medium hover:bg-white/20', focusRing)}>
            {fullscreen.active ? <Minimize className="h-5 w-5" aria-hidden /> : <Maximize className="h-5 w-5" aria-hidden />}{fullscreen.active ? 'Leave full screen' : 'Full screen'}
          </button>
        )}
        <Link to="/coach/templates" className={cn('inline-flex min-h-12 items-center rounded-xl px-5 font-medium text-white/70 hover:text-white', focusRing)}>Back to workouts</Link>
      </div>
    </div>
  );
}

function Stage({ sessionId }: { sessionId: string }) {
  const navigate = useNavigate();
  const display = useDisplaySession(sessionId);
  const { session, position, timeline, run, setSound, offline, busy, pendingAction } = display;
  const fullscreen = useFullscreen();
  const status = session?.status;
  const canWake = useWakeLock(Boolean(session) && status !== 'ended');
  const [controls, setControls] = useState(true);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [shelfOpen, setShelfOpen] = useState(false);

  // Controls fade while a session runs and return on any input.
  useEffect(() => {
    let timer = 0;
    const wake = () => { setControls(true); window.clearTimeout(timer); timer = window.setTimeout(() => setControls(false), 4000); };
    wake();
    const events = ['pointermove', 'pointerdown', 'keydown'] as const;
    events.forEach(name => window.addEventListener(name, wake));
    return () => { window.clearTimeout(timer); events.forEach(name => window.removeEventListener(name, wake)); };
  }, []);

  // Tell the remote this screen is open.
  useEffect(() => {
    if (!session || status === 'ended') return;
    // A database call is only sent once it is awaited or given a `then`.
    const beat = () => { if (navigator.onLine) void supabase.rpc('display_heartbeat', { _session_id: sessionId }).then(() => undefined); };
    beat();
    const timer = window.setInterval(beat, 20_000);
    return () => window.clearInterval(timer);
  }, [sessionId, Boolean(session), status]); // eslint-disable-line react-hooks/exhaustive-deps

  // State changes are announced in words, not only by colour.
  const previous = useRef({ status, offline });
  useEffect(() => {
    const before = previous.current;
    previous.current = { status, offline };
    const message = before.offline && !offline ? 'Back online' : before.status === 'paused' && status === 'running' ? 'Resumed' : null;
    if (!message) return;
    setNotice(message);
    const timer = window.setTimeout(() => setNotice(null), 3000);
    return () => window.clearTimeout(timer);
  }, [status, offline]);

  // Optional tones: 3-2-1 before a timed segment ends, and one when the next begins.
  const lastTone = useRef({ index: -1, second: -1 });
  useEffect(() => {
    if (!session?.sound || status !== 'running' || !position?.segment) { lastTone.current = { index: position?.index ?? -1, second: -1 }; return; }
    setSoundBlocked(!audioReady());
    if (position.index !== lastTone.current.index) {
      if (lastTone.current.index !== -1) segmentTone();
      lastTone.current = { index: position.index, second: -1 };
    }
    if (position.remainingMs != null) {
      const second = Math.ceil(position.remainingMs / 1000);
      if (second >= 1 && second <= 3 && second !== lastTone.current.second) { lastTone.current.second = second; countdownTick(); }
    }
  }, [session?.sound, status, position]);

  const toggleSound = useCallback(() => { if (!session) return; if (!session.sound) unlockAudio(); void setSound(!session.sound); }, [session, setSound]);

  const pacingRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (confirmEnd || event.metaKey || event.ctrlKey || event.altKey || target.closest('input,textarea,select,[role="dialog"]')) return;
      unlockAudio();
      switch (event.key) {
        case ' ':
          if (target.closest('button,a')) return; // the focused control handles its own Space
          event.preventDefault(); void run('toggle'); break;
        case 'ArrowRight': event.preventDefault(); void run(event.shiftKey ? 'skip' : 'next'); break;
        case 'ArrowLeft': event.preventDefault(); void run('previous'); break;
        case 'r': case 'R': void run('repeat'); break;
        case 'p': case 'P': pacingRef.current(); break;
        case 'c': case 'C': setShelfOpen(value => !value); break;
        case 'Escape': setShelfOpen(false); break;
        case 'm': case 'M': toggleSound(); break;
        case 'f': case 'F': fullscreen.toggle(); break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmEnd, run, toggleSound, fullscreen.toggle]); // eslint-disable-line react-hooks/exhaustive-deps

  // After a session ends the screen returns to the waiting room, ready for the next class.
  useEffect(() => {
    if (status !== 'ended') return;
    const timer = window.setTimeout(() => navigate('/coach/display', { replace: true }), 45_000);
    return () => window.clearTimeout(timer);
  }, [status, navigate]);

  const content = useMemo(() => (session ? parseProgram(session.content) : null), [session?.content]); // eslint-disable-line react-hooks/exhaustive-deps
  const outline = useMemo(() => stepOutline(timeline), [timeline]);
  const currentStep = content?.blocks.flatMap(block => block.steps).find(item => item.id === position?.segment?.stepId) ?? null;
  const pacingStep = useMemo(() => {
    const step = content?.blocks.flatMap(block => block.steps).find(item => item.id === position?.segment?.stepId);
    return step?.mode === 'ladder' ? step : null;
  }, [content, position?.segment?.stepId]);
  const togglePacing = useCallback(() => {
    if (!pacingStep || busy || status === 'ended') return;
    void display.setPacing(pacingStep.id, pacingStep.capSeconds ? null : 600);
  }, [pacingStep, busy, status, display]);
  pacingRef.current = togglePacing;

  if (display.error) {
    return (
      <div className={cn(shell, 'flex flex-col items-center justify-center gap-4 p-8 text-center')}>
        <h1 className="font-hero text-3xl uppercase">This session is not available</h1>
        <p className="max-w-md text-white/70">It may have been started from another account, or the link is out of date.</p>
        <Link to="/coach/display" className={cn('inline-flex min-h-12 items-center rounded-xl bg-white/10 px-5 font-medium hover:bg-white/20', focusRing)}>Go to the studio screen</Link>
      </div>
    );
  }
  if (!session || !position || !content) {
    return <div className={cn(shell, 'flex items-center justify-center')}><Loader2 className="h-10 w-10 animate-spin text-drake-gold" aria-label="Loading session" /></div>;
  }

  const segment = position.segment;
  const running = status === 'running';
  const stepNumber = segment ? outline.findIndex(step => position.index >= step.firstIndex && position.index <= step.lastIndex) + 1 : outline.length;
  const working = segment?.kind === 'work';
  const live = Boolean(segment) && status !== 'ready' && status !== 'ended';
  const rail = live ? segment!.rail : null;
  const selfPaced = live && segment!.selfPaced;
  const headline = status === 'ended' ? 'Session ended'
    : position.complete ? 'Session complete'
    : status === 'ready' ? session.title
    : working ? segment!.title : SEGMENT_HEADLINE[segment!.kind];
  const headlineUnits = headline.length > 40 ? 3.2 : headline.length > 26 || rail ? 3.9 : 4.6;
  const subline = status === 'ended' ? 'Thank you for training at Drake Fitness.'
    : position.complete ? 'Strong work. Walk it off and breathe through the nose.'
    : status === 'ready' ? `About ${shortDuration(Math.max(60, Math.round(estimateSeconds(content) / 60) * 60))} · ${countSteps(content)} movements`
    : working ? [segment!.dose, segment!.load].filter(Boolean).join(' · ')
    : segment!.kind === 'switch' ? segment!.title
    : [segment!.title, segment!.dose].filter(Boolean).join(' · ');
  const showClock = live;
  const clockText = !segment ? '' : position.remainingMs != null ? formatClock(position.remainingMs, true) : formatClock(position.elapsedMs);
  const stateWord = status === 'ready' ? 'Ready · press Start' : status === 'paused' ? 'Paused' : notice;
  const visible = controls || !running || shelfOpen;
  const controlButton = cn('inline-flex h-[max(3rem,calc(var(--u)*3.2))] w-[max(3rem,calc(var(--u)*3.2))] items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-40 motion-reduce:transition-none', focusRing);
  const icon = 'h-[45%] w-[45%]';

  return (
    <div className={cn(shell, 'grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] select-none', !visible && 'cursor-none')} style={FRAME}>
      <SEO title={`${session.title} · Studio screen`} description="Studio display" />

      <header className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b-[max(3px,calc(var(--u)*0.25))] border-drake-teal px-[calc(var(--u)*2.5)] py-[calc(var(--u)*1.2)]">
        <p className="flex min-w-0 max-w-full flex-1 items-center gap-[calc(var(--u)*1)] font-hero uppercase tracking-[0.08em]" style={size(1.35, '0.8rem')}>
          <span className="truncate text-white/75">{session.class_name ?? session.title}</span>
          {segment && status !== 'ready' && <span className="max-w-[50%] truncate rounded-md bg-drake-teal px-[calc(var(--u)*0.8)] py-[calc(var(--u)*0.2)] text-white">{segment.blockTitle}</span>}
        </p>
        <p className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-[calc(var(--u)*1.5)] font-hero uppercase tabular-nums tracking-[0.08em] [overflow-wrap:anywhere]" style={size(1.35, '0.8rem')}>
          {segment?.round && status !== 'ready' && <span className="text-drake-gold">
            {segment.cycle && segment.cycle.total > 1 ? `Ladder ${segment.cycle.current} of ${segment.cycle.total} · ` : ''}{segment.round.unit} {segment.round.current} of {segment.round.total}
          </span>}
          {selfPaced && <span className="text-drake-gold">Self-paced</span>}
          <span className="text-white/75">{formatStudio(new Date(display.serverNow()), { hour: 'numeric', minute: '2-digit' })}</span>
        </p>
      </header>

      <main className="flex min-h-0 min-w-0 max-w-full flex-col items-center gap-[calc(var(--u)*1.1)] overflow-y-auto px-[calc(var(--u)*4)] py-2 text-center [justify-content:safe_center] [overflow-wrap:anywhere] [&>*]:shrink-0" aria-live="polite" aria-atomic="true">
        {segment?.side && status !== 'ready' && (
          <p className="rounded-full border-[max(2px,calc(var(--u)*0.15))] border-drake-gold px-[calc(var(--u)*1.4)] py-[calc(var(--u)*0.2)] font-hero uppercase tracking-[0.14em] text-drake-gold" style={size(1.6, '0.9rem')}>{segment.side} side</p>
        )}
        <h1 className="line-clamp-2 max-w-full text-balance font-hero uppercase leading-[0.95]" style={size(headlineUnits, '1.75rem')}>{headline}</h1>
        {live && segment!.kind !== 'rest' && <ComplexFlow parts={segment!.parts} variant="screen" />}
        {subline && <p className="line-clamp-2 max-w-full font-heading font-semibold text-white/85" style={size(2.3, '1.1rem')}>{subline}</p>}

        {showClock && (
          <p className={cn('font-hero leading-none tabular-nums', running ? 'text-drake-gold' : 'text-white/50')} style={size(rail ? 8.5 : 10.5, '4rem')}
            role="timer" aria-label={position.remainingMs != null ? `${clockText} remaining` : `${clockText} elapsed`}>{clockText}</p>
        )}
        {showClock && !(selfPaced && rail) && (selfPaced || position.remainingMs == null) && (
          <p className={cn('font-hero uppercase tracking-[0.16em]', selfPaced ? 'text-white/75' : 'text-white/50')} style={size(1.1, '0.75rem')}>
            {!selfPaced ? 'Stopwatch · coach moves on when the group is ready' : 'Self-paced · rest as needed'}
          </p>
        )}
        {rail && <RoundRail rail={rail} current={selfPaced ? null : segment!.round?.current ?? null} variant="screen" />}

        {status === 'ready' && (
          <ol className="mt-[calc(var(--u)*1)] grid max-w-full grid-flow-col auto-cols-fr gap-[calc(var(--u)*2.5)] text-left">
            {content.blocks.slice(0, 6).map(block => (
              <li key={block.id} className="min-w-0">
                <p className="truncate font-hero uppercase tracking-[0.1em] text-drake-gold" style={size(1.2, '0.75rem')}>{block.title}</p>
                <ul className="mt-[calc(var(--u)*0.4)] text-white/75" style={size(1.15, '0.75rem')}>
                  {block.steps.slice(0, 6).map(step => <li key={step.id} className="truncate">{step.name}</li>)}
                  {block.steps.length > 6 && <li className="text-white/50">+ {block.steps.length - 6} more</li>}
                </ul>
              </li>
            ))}
          </ol>
        )}

        {segment && status !== 'ready' && status !== 'ended' && segment.kind !== 'rest' && segment.cues.length > 0 && (
          <ul className="flex max-w-full flex-wrap items-center justify-center gap-x-[calc(var(--u)*1.6)] gap-y-1 font-heading font-semibold uppercase tracking-[0.06em] text-white/90" style={size(1.7, '0.95rem')}>
            {segment.cues.slice(0, 3).map((cue, index) => (
              <li key={cue} className="flex min-w-0 max-w-full items-center gap-[calc(var(--u)*1.6)]">{index > 0 && <span aria-hidden className="shrink-0 text-drake-gold">·</span>}<span className="min-w-0 [overflow-wrap:anywhere]">{cue}</span></li>
            ))}
          </ul>
        )}
        {working && segment!.stop && status !== 'ready' && <p className="max-w-full truncate text-white/55" style={size(1.2, '0.8rem')}>{segment!.stop}</p>}
      </main>

      <footer className="min-w-0 max-w-full">
        {shelfOpen && status !== 'ended' && (
          <section id="coaching-shelf" aria-label="Coaching shelf" className="max-h-[45dvh] overflow-y-auto border-t border-border bg-background px-4 py-3 text-foreground sm:px-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0"><h2 className="font-heading text-lg font-semibold">Coaching shelf</h2><p className="truncate text-sm text-muted-foreground">{currentStep?.name ?? session.title}</p></div>
              <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label="Close coaching shelf" onClick={() => setShelfOpen(false)}><X aria-hidden /></Button>
            </div>
            <div className="grid min-w-0 gap-4 md:grid-cols-2">
              <div className="min-w-0 space-y-3">
                <LiveTune step={currentStep} segment={position.segment} disabled={offline || (busy && !pendingAction?.startsWith('tune-'))} pendingAction={pendingAction} onTune={display.tuneStep} />
                <QuickSwaps step={currentStep} disabled={busy || offline} onSwap={display.overrideStep} />
              </div>
              <SetTally sessionId={session.id} step={currentStep} segment={position.segment} ended={false} />
            </div>
          </section>
        )}
        <div className="flex min-w-0 max-w-full flex-col items-stretch justify-between gap-2 px-[calc(var(--u)*2.5)] pb-[calc(var(--u)*1.3)] lg:flex-row lg:items-end lg:gap-6">
          <div className="min-w-0 max-w-full lg:flex-1">
            {status !== 'ended' && !position.complete && (
              <p className="truncate font-hero uppercase tracking-[0.08em]" style={size(1.5, '0.85rem')}>
                <span className="text-white/50">Next </span>{status === 'ready' ? nextLabel(timeline[0] ?? null) : nextLabel(position.next)}
              </p>
            )}
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-white/55" style={size(1.05, '0.75rem')}>
              {outline.length > 0 && status !== 'ended' && <span>Movement {Math.max(1, stepNumber)} of {outline.length}</span>}
              {offline && <span className="rounded bg-warning px-2 py-0.5 font-semibold uppercase tracking-wide text-warning-foreground">Offline · timer keeps running</span>}
              {session.sound && soundBlocked && <span>Sound is on: press any key on this screen to allow it</span>}
              {!canWake && visible && <span>This screen may sleep: turn off sleep in its settings</span>}
            </p>
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-[calc(var(--u)*1)] lg:shrink-0">
            {stateWord && <p role="status" className="rounded-full bg-white px-[calc(var(--u)*1.4)] py-[calc(var(--u)*0.4)] font-hero uppercase tracking-[0.12em] text-drake-dark" style={size(1.3, '0.8rem')}>{stateWord}</p>}
            {status !== 'ended' && (
              <div className={cn('flex min-w-0 max-w-full flex-wrap items-center justify-end gap-[calc(var(--u)*0.6)] transition-opacity duration-500 focus-within:opacity-100 motion-reduce:transition-none', visible ? 'opacity-100' : 'pointer-events-none opacity-0')}>
                <Button variant="ghost" type="button" className={controlButton} disabled={busy} loading={pendingAction === 'previous'} onClick={() => void run('previous')} aria-label="Previous"><SkipBack className={icon} aria-hidden /></Button>
                <Button variant="ghost" type="button" className={cn(controlButton, 'bg-drake-gold text-drake-dark hover:bg-drake-gold-hover')} disabled={busy}
                  loading={pendingAction === 'toggle'} onClick={() => { unlockAudio(); void run('toggle'); }} aria-label={running ? 'Pause' : status === 'ready' ? 'Start' : 'Resume'}>
                  {running ? <Pause className={icon} aria-hidden /> : <Play className={icon} aria-hidden />}
                </Button>
                <Button variant="ghost" type="button" className={controlButton} disabled={busy} loading={pendingAction === 'next'} onClick={() => void run('next')} aria-label="Next"><SkipForward className={icon} aria-hidden /></Button>
                <Button variant="ghost" type="button" className={controlButton} aria-label="Coaching shelf" aria-expanded={shelfOpen} aria-controls="coaching-shelf" aria-keyshortcuts="C" title="Coaching shelf (C)" onClick={() => setShelfOpen(value => !value)}><SlidersHorizontal className={icon} aria-hidden /></Button>
                {pacingStep && (
                  <Button variant="ghost" type="button" className={cn(controlButton, 'w-auto gap-2 px-[max(1rem,calc(var(--u)*1.4))] font-medium')} disabled={busy} loading={pendingAction === 'pacing'}
                    onClick={togglePacing} aria-keyshortcuts="P" title="Switch pacing (P)" aria-label={pacingStep.capSeconds ? "Switch to coach-led, round by round" : "Switch to self-paced with a 10 minute cap"}>
                    <Timer className={icon} aria-hidden />{pacingStep.capSeconds ? 'To coach-led' : 'To self-paced'}
                  </Button>
                )}
                <Button variant="ghost" type="button" className={controlButton} disabled={busy} loading={pendingAction === 'sound'} onClick={toggleSound} aria-label={session.sound ? 'Turn sound off' : 'Turn sound on'} aria-pressed={session.sound}>
                  {session.sound ? <Volume2 className={icon} aria-hidden /> : <VolumeX className={icon} aria-hidden />}
                </Button>
                {fullscreen.supported && (
                  <Button variant="ghost" type="button" className={controlButton} onClick={fullscreen.toggle} aria-label={fullscreen.active ? 'Leave full screen' : 'Full screen'}>
                    {fullscreen.active ? <Minimize className={icon} aria-hidden /> : <Maximize className={icon} aria-hidden />}
                  </Button>
                )}
                <Button variant="ghost" type="button" className={controlButton} disabled={busy} onClick={() => setConfirmEnd(true)} aria-label="End session"><Square className={icon} aria-hidden /></Button>
                <Link to="/coach/templates" className={controlButton} aria-label="Leave the studio screen"><X className={icon} aria-hidden /></Link>
              </div>
            )}
            {status === 'ended' && <Link to="/coach/display" className={cn('inline-flex min-h-12 items-center rounded-xl bg-white/10 px-5 font-medium hover:bg-white/20', focusRing)}>Wait for the next workout</Link>}
          </div>
        </div>
        <div className="h-[max(6px,calc(var(--u)*0.5))] bg-white/10" aria-hidden>
          <div className="h-full bg-drake-gold" style={{ width: `${Math.round((position.progress ?? (status === 'ended' || position.complete ? 1 : 0)) * 1000) / 10}%` }} />
        </div>
      </footer>

      <ConfirmDialog open={confirmEnd} onOpenChange={setConfirmEnd} destructive title="End this session?" confirmLabel="End session"
        description="The timer stops on every device and the session is closed. This cannot be undone."
        busy={pendingAction === 'end'} onConfirm={async () => { if (await run('end')) setConfirmEnd(false); }} />
    </div>
  );
}

export default function StudioDisplay() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [portraitPhone, setPortraitPhone] = useState(() => window.matchMedia('(max-width: 767px) and (orientation: portrait)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px) and (orientation: portrait)');
    const update = () => setPortraitPhone(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('app-shell', 'dark');
    return () => { root.classList.remove('app-shell', 'dark'); };
  }, []);
  if (portraitPhone && searchParams.get('view') !== 'tv') {
    return (
      <main className="app-shell dark flex min-h-dvh items-center justify-center bg-background p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-foreground">
        <SEO title="Studio screen · Choose a device" description="Open your workout remote or the studio TV layout." />
        <div className="w-full max-w-md space-y-5">
          <Monitor className="h-10 w-10 text-primary" aria-hidden />
          <h1 className="font-hero text-3xl uppercase">Studio TV screen</h1>
          <p className="text-muted-foreground">This layout is for the wall display. Your phone remote has the timer, workout and coaching controls.</p>
          {sessionId ? <Button asChild className="min-h-12 w-full"><Link to={`/coach/remote/${sessionId}`}><Smartphone aria-hidden />Open phone remote</Link></Button> : <ActiveSessionLinks />}
          <Button variant="outline" className="min-h-12 w-full" onClick={() => setSearchParams(current => { current.set('view', 'tv'); return current; }, { replace: true })}><Monitor aria-hidden />View TV layout anyway</Button>
          <Button asChild variant="ghost" className="min-h-12 w-full"><Link to="/coach/templates">Back to workouts</Link></Button>
        </div>
      </main>
    );
  }
  return sessionId ? <Stage key={sessionId} sessionId={sessionId} /> : (<><SEO title="Studio screen" description="Studio display" /><Lobby /></>);
}
