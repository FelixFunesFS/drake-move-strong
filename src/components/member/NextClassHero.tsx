import { Link } from 'react-router-dom';
import { CalendarPlus, MapPin, Monitor, Navigation } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useNow } from '@/hooks/useNow';
import { downloadClassIcs } from '@/lib/classCalendar';
import { STUDIO_ADDRESS, classMoment, formatClassRange, startsIn } from '@/lib/studioTime';

export interface SessionRow {
  id: string;
  start_time: string;
  end_time: string;
  capacity: number;
  booked_count: number | null;
  instructor_name: string | null;
  classes: { is_online: boolean | null; location: string | null; class_types: { name: string } | null } | null;
}
export interface UpcomingBooking { id: string; schedule_id: string; class_schedules: SessionRow }

export const sessionName = (session: SessionRow) => session.classes?.class_types?.name ?? 'Studio Class';
export const spotsLeft = (session: SessionRow) => Math.max(0, session.capacity - (session.booked_count ?? 0));
const studioPlace = (session: SessionRow) => session.classes?.location || STUDIO_ADDRESS;
/** Self check-in opens half an hour before a studio class. */
const CHECK_IN_OPENS_MS = 30 * 60_000;

interface Props {
  loading: boolean;
  failed: boolean;
  booking?: UpcomingBooking;
  /** Other classes already booked after this one. */
  moreBooked: number;
  /** The next class the member could book, shown when nothing is booked. */
  suggestion?: SessionRow;
  hasCredits: boolean;
  busyId: string | null;
  onBook: (scheduleId: string) => void;
  onCancel: (bookingId: string) => void;
  onJoin: (scheduleId: string) => void;
}

function Details({ session }: { session: SessionRow }) {
  const online = Boolean(session.classes?.is_online);
  return (
    <>
      <p className="mt-2 text-balance font-hero text-2xl uppercase leading-tight">{sessionName(session)}</p>
      <p className="mt-1 font-medium tabular-nums">{formatClassRange(session.start_time, session.end_time)}</p>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
        {online ? <Monitor className="h-4 w-4 shrink-0" aria-hidden /> : <MapPin className="h-4 w-4 shrink-0" aria-hidden />}
        <span className="min-w-0">{online ? 'Zoom · link is in your confirmation email' : studioPlace(session)}</span>
      </p>
      {session.instructor_name && <p className="mt-0.5 pl-[22px] text-sm text-muted-foreground">with {session.instructor_name}</p>}
    </>
  );
}

/** The top of the member home. It answers one question: what is my next step? A booked class, or the next one to book. */
export function NextClassHero({ loading, failed, booking, moreBooked, suggestion, hasCredits, busyId, onBook, onCancel, onJoin }: Props) {
  const now = useNow();
  const frame = 'rounded-xl border border-l-4 border-l-accent bg-card p-5 text-foreground';

  if (loading) return <section aria-label="Your next class" className={frame}><Skeleton className="h-4 w-28" /><Skeleton className="mt-3 h-16 w-full" /></section>;
  if (failed) return <section aria-label="Your next class" className={frame}><h2 className="app-kicker">Your next class</h2><p role="alert" className="mt-2 text-sm text-destructive">We couldn't load your classes. Check your connection and reload.</p></section>;

  if (booking) {
    const session = booking.class_schedules;
    const online = Boolean(session.classes?.is_online);
    const moment = classMoment(session.start_time, session.end_time, now);
    const kicker = moment === 'now' ? 'Happening now' : moment === 'today' ? `Today · starts in ${startsIn(session.start_time, now)}` : moment === 'tomorrow' ? 'Tomorrow' : 'Your next class';
    const checkInOpen = !online && moment !== 'later' && Date.parse(session.start_time) - now <= CHECK_IN_OPENS_MS;
    return (
      <section aria-labelledby="next-class" className={frame}>
        <h2 id="next-class" className="app-kicker">{kicker}</h2>
        <Details session={session} />
        {checkInOpen && <p className="mt-3 rounded-lg bg-highlight px-3 py-2 text-sm text-highlight-foreground">At the studio? Scan the code by the door to check in.</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {online
            ? <Button variant="gold" onClick={() => onJoin(session.id)}><Monitor className="h-4 w-4" />Join on Zoom</Button>
            : <Button asChild variant="outline"><a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(studioPlace(session))}`} target="_blank" rel="noopener noreferrer"><Navigation className="h-4 w-4" />Directions</a></Button>}
          <Button variant="outline" onClick={() => downloadClassIcs({ uid: booking.id, title: `${sessionName(session)} — Drake Fitness`, start: session.start_time, end: session.end_time, location: online ? 'Zoom (online)' : STUDIO_ADDRESS })}><CalendarPlus className="h-4 w-4" />Add to calendar</Button>
          {moment !== 'now' && <Button variant="ghost" disabled={Boolean(busyId)} loading={busyId === booking.id} loadingText="Cancelling…" onClick={() => onCancel(booking.id)}>Cancel</Button>}
          {moreBooked > 0 && <Button asChild variant="link"><Link to="/member/bookings">+{moreBooked} more booked</Link></Button>}
        </div>
      </section>
    );
  }

  if (!suggestion) {
    return (
      <section aria-labelledby="next-class" className={frame}>
        <h2 id="next-class" className="app-kicker">Your next class</h2>
        <p className="mt-2 text-sm text-muted-foreground">No open classes in the next two weeks yet.</p>
        <Button asChild variant="outline" className="mt-4"><Link to="/member/bookings">See the full schedule</Link></Button>
      </section>
    );
  }

  const left = spotsLeft(suggestion);
  return (
    <section aria-labelledby="next-class" className={frame}>
      <h2 id="next-class" className="app-kicker">Book your next class</h2>
      <Details session={suggestion} />
      <p className="mt-2 text-sm font-medium text-link">{left === 0 ? 'Full · waitlist open' : `${left} ${left === 1 ? 'spot' : 'spots'} left`}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {hasCredits
          ? <Button variant={left === 0 ? 'secondary' : 'gold'} disabled={Boolean(busyId)} loading={busyId === suggestion.id} loadingText={left === 0 ? 'Joining…' : 'Booking…'} onClick={() => onBook(suggestion.id)}>{left === 0 ? 'Join the waitlist' : 'Book this class'}</Button>
          : <Button asChild variant="gold"><Link to="/member/billing">Get class credits</Link></Button>}
        <Button asChild variant="link"><Link to="/member/bookings">Pick another time</Link></Button>
      </div>
      {!hasCredits && <p className="mt-2 text-sm text-muted-foreground">You're out of class credits. Add some and you can book in one tap.</p>}
    </section>
  );
}
