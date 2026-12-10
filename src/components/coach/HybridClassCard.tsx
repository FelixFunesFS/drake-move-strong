import { Link } from 'react-router-dom';
import { ClipboardList, MapPin, Monitor, MonitorPlay } from 'lucide-react';
import { RosterFlagChips } from '@/components/coach/RosterFlagChips';
import { SessionRoster } from '@/components/coach/SessionRoster';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { ClassPlan } from '@/hooks/useWorkouts';
import type { RosterFlags } from '@/hooks/useRosterFlags';
import { slotWorkoutSession, type HybridSession, type HybridSlot } from '@/lib/hybridClasses';
import { formatClassTime } from '@/lib/studioTime';

export interface CoachSession extends HybridSession { status: string | null; cancellation_reason: string | null; instructor_name: string | null }
interface Props {
  slot: HybridSlot<CoachSession>; open: boolean; onToggle: () => void; isAdmin: boolean;
  plans?: Map<string, ClassPlan>; displays?: Map<string, { id: string; title: string }>;
  flags?: Map<string, RosterFlags>; onPlan: (session: CoachSession) => void;
  onPresent: (id: string) => void; onCancel: (session: CoachSession) => void;
}
export function HybridClassCard({ slot, open, onToggle, isAdmin, plans, displays, flags, onPlan, onPresent, onCancel }: Props) {
  const session = slot.primary;
  const workoutSession = slotWorkoutSession(slot, displays, plans);
  const plan = plans?.get(workoutSession.id);
  const live = displays?.get(workoutSession.id);
  const cancelled = session.status === 'cancelled';
  const over = Date.parse(session.end_time) < Date.now();
  const hybrid = slot.sessions.length > 1;
  const differentPlans = new Set(slot.sessions.map(s => plans?.get(s.id)?.templateId).filter(Boolean)).size > 1;
  const multipleDisplays = slot.sessions.filter(s => displays?.has(s.id)).length > 1;
  return <Card className="shadow-card text-foreground"><CardContent className="space-y-4 py-5">
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0 space-y-2">
        <p className="app-kicker">{formatClassTime(session.start_time)} – {formatClassTime(session.end_time)} ET{hybrid ? ' · Hybrid class' : ''}</p>
        <h3 className="break-words text-lg font-semibold">{slot.title}</h3>
        {session.instructor_name && <p className="text-sm text-muted-foreground">{session.instructor_name}</p>}
        {cancelled && <p className="text-sm text-destructive">Cancelled: {session.cancellation_reason}</p>}
        {live && <p className="text-sm font-medium text-link">On the studio screen: {live.title}</p>}
      </div>
      {!cancelled ? <div className="flex flex-wrap gap-2 lg:max-w-sm lg:justify-end">
        <Button size="sm" variant={open ? 'default' : 'outline'} aria-expanded={open} aria-controls={`rosters-${slot.id}`} onClick={onToggle}>{open ? 'Hide rosters' : 'Roster & check-in'}</Button>
        {!differentPlans && !multipleDisplays && (live ? <Button size="sm" variant="outline" asChild><Link to={`/coach/remote/${live.id}`}><MonitorPlay className="h-4 w-4" />Workout remote</Link></Button> : !over && <Button size="sm" variant="outline" onClick={() => onPresent(workoutSession.id)}><MonitorPlay className="h-4 w-4" />Present workout</Button>)}
      </div> : <Badge variant="destructive">Cancelled</Badge>}
    </div>
    {!cancelled && !over && !differentPlans && <div className="flex flex-wrap items-center gap-2 text-sm"><ClipboardList className="h-4 w-4 text-muted-foreground" /><span>{plan ? `Planned: ${plan.title}` : 'No workout planned'}</span><Button variant="link" size="sm" onClick={() => onPlan(workoutSession)}>{plan ? 'Change plan' : 'Plan workout'}</Button></div>}
    {plan?.note && <p className="break-words text-sm text-muted-foreground">Handoff note: {plan.note}</p>}
    {(differentPlans || multipleDisplays) && <p role="status" className="text-sm text-warning">{multipleDisplays ? 'Both audiences have live screens.' : 'Studio and Zoom have different workout plans.'} Select the audience below to keep its workout separate.</p>}
    <div id={`rosters-${slot.id}`} className={hybrid ? 'grid gap-5 border-t pt-4 xl:grid-cols-2' : 'border-t pt-4'}>
      {slot.sessions.map(lane => <section key={lane.id} aria-label={`${lane.classes.is_online ? 'Zoom' : 'In-Studio'} roster`} className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="flex items-center gap-2 text-sm font-semibold">{lane.classes.is_online ? <Monitor className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}{lane.classes.is_online ? 'Zoom' : 'In-Studio'}<span className="font-normal tabular-nums text-muted-foreground">{lane.booked_count ?? 0}/{lane.capacity} booked</span></h4>
          {!cancelled && Date.parse(lane.start_time) > Date.now() && <Button variant="ghost" size="sm" className="text-destructive" onClick={() => onCancel(lane)}>Cancel {lane.classes.is_online ? 'Zoom' : 'Studio'}</Button>}
        </div>
        {!cancelled && <RosterFlagChips flags={flags?.get(lane.id)} className="mt-2" />}
        {(differentPlans || multipleDisplays) && <div className="flex flex-wrap gap-2"><Button size="sm" variant="link" onClick={() => onPlan(lane)}>{plans?.get(lane.id)?.title ?? 'Plan workout'}</Button>{displays?.get(lane.id) ? <Button size="sm" variant="outline" asChild><Link to={`/coach/remote/${displays.get(lane.id)?.id}`}>Workout remote</Link></Button> : !over && <Button size="sm" variant="outline" onClick={() => onPresent(lane.id)}>Present workout</Button>}</div>}
        {open && !cancelled && <SessionRoster scheduleId={lane.id} started={Date.parse(lane.start_time) <= Date.now()} isAdmin={isAdmin} />}
      </section>)}
    </div>
  </CardContent></Card>;
}
