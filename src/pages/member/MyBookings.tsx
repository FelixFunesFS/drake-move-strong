import { useCallback, useEffect, useState, useRef } from 'react';
import { Calendar, CheckCircle2, Clock, Loader2, MapPin, Monitor, Users, Wallet } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { SEO } from '@/components/SEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import { ClassWeekStrip } from '@/components/schedule/ClassWeekStrip';
import { useClassDate } from '@/hooks/useClassDate';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';
import { bookingWithinWindow } from '@/lib/billingRules';
import { billingEnvironment } from '@/hooks/useClassBooking';
import { downloadClassIcs } from '@/lib/classCalendar';
import { flushQueuedMessages } from '@/lib/messagingClient';
import { STUDIO_ADDRESS, addDaysToKey, formatClassRange, formatClassStart, formatStudio, studioDateKey } from '@/lib/studioTime';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { isTimeoutError, withTimeout } from '@/lib/withTimeout';

interface ScheduleRow {
  id: string;
  start_time: string;
  end_time: string;
  capacity: number;
  booked_count: number | null;
  status: string | null;
  instructor_name: string | null;
  classes: { is_online: boolean | null; location: string | null; class_types: { name: string } | null } | null;
}

interface BookingRow {
  id: string;
  schedule_id: string;
  status: string | null;
  checked_in: boolean | null;
  credits_used: number | null;
  class_schedules: ScheduleRow | null;
}

interface WaitlistRow {
  id: string;
  schedule_id: string;
  position: number;
  class_schedules: ScheduleRow | null;
}

export default function MyBookings() {
  const { user } = useAuth();
  const online = useOnlineStatus();
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistRow[]>([]);
  const [upcomingClasses, setUpcomingClasses] = useState<ScheduleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const actionPending = useRef(false);
  const [selectedClass, setSelectedClass] = useState<ScheduleRow | null>(null);

  const env = billingEnvironment();
  const [params, setParams] = useSearchParams();
  const linkedClassId = params.get('class');
  const today = studioDateKey(new Date());
  const maxDate = addDaysToKey(today, 30);
  const classDate = useClassDate(today, maxDate);
  const [view, setView] = useState('schedule');
  const [historyLimit, setHistoryLimit] = useState(10);
  const [hasOlderBookings, setHasOlderBookings] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const nowIso = new Date().toISOString();
    const horizonIso = new Date(Date.now() + 30 * 86400_000).toISOString();
    const [{ data: bData, error: bError }, { data: wData, error: wError }, { data: sData, error: sError }] = await Promise.all([
      supabase
        .from('bookings')
        .select('id,schedule_id,status,checked_in,credits_used,class_schedules(id,start_time,end_time,capacity,booked_count,status,instructor_name,classes(is_online,location,class_types(name)))')
        .eq('user_id', user.id)
        .order('booked_at', { ascending: false })
        .limit(40),
      supabase
        .from('waitlist')
        .select('id,schedule_id,position,class_schedules(id,start_time,end_time,capacity,booked_count,status,instructor_name,classes(is_online,location,class_types(name)))')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true }),
      supabase
        .from('class_schedules')
        .select('id,start_time,end_time,capacity,booked_count,status,instructor_name,classes(is_online,location,class_types(name))')
        .in('status', ['scheduled', 'pending_capacity'])
        .gte('start_time', nowIso)
        .lte('start_time', horizonIso)
        .order('start_time', { ascending: true })
        .limit(200),
    ]);
    if (bError || wError || sError) toast.error('Unable to load classes. Please try again.');
    setBookings((bData as unknown as BookingRow[]) ?? []);
    setHasOlderBookings((bData?.length ?? 0) === 40);
    setWaitlist((wData as unknown as WaitlistRow[]) ?? []);
    setUpcomingClasses((sData as unknown as ScheduleRow[]) ?? []);
    setLoading(false);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  // A class picked on the public schedule opens straight into its booking sheet.
  useEffect(() => {
    if (!linkedClassId || upcomingClasses.length === 0) return;
    const linked = upcomingClasses.find(cls => cls.id === linkedClassId);
    if (linked) { setSelectedClass(linked); setView('schedule'); }
    setParams(previous => { const next = new URLSearchParams(previous); next.delete('class'); return next; }, { replace: true });
  }, [linkedClassId, upcomingClasses, setParams]);

  const showMoreHistory = async () => {
    if (historyLimit < past.length) { setHistoryLimit(current => current + 10); return; }
    if (!user || loadingHistory) return;
    setLoadingHistory(true);
    try {
      const { data, error } = await supabase.from('bookings')
        .select('id,schedule_id,status,checked_in,credits_used,class_schedules(id,start_time,end_time,capacity,booked_count,status,instructor_name,classes(is_online,location,class_types(name)))')
        .eq('user_id', user.id).order('booked_at', { ascending: false }).range(bookings.length, bookings.length + 19);
      if (error) throw error;
      const older = (data ?? []) as unknown as BookingRow[];
      setBookings(current => { const ids = new Set(current.map(item => item.id)); return [...current, ...older.filter(item => !ids.has(item.id))]; });
      setHasOlderBookings(older.length === 20);
      setHistoryLimit(current => current + 10);
    } catch { toast.error('Unable to load older classes. Please try again.'); }
    finally { setLoadingHistory(false); }
  };

  const handleBook = async (scheduleId: string) => {
    if (!online) { toast.error("You're offline. Reconnect to book a class."); return; }
    if (actionPending.current) return false;
    actionPending.current = true;
    setBusyId(scheduleId);
    try {
      const { data, error } = await withTimeout(supabase.rpc('book_class_atomic', { _schedule_id: scheduleId, _environment: env }));
      if (error) { toast.error(error.message); return false; }
      const res = data as { outcome?: string; waitlist_position?: number } | null;
      toast.success(res?.outcome === 'waitlisted' ? `Added to waitlist (#${res.waitlist_position})` : 'Class booked');
      flushQueuedMessages();
      void load();
      return true;
    } catch (cause) {
      if (isTimeoutError(cause)) toast.error(cause.message, { action: { label: 'Retry', onClick: () => void handleBook(scheduleId) } });
      else toast.error(cause instanceof Error ? cause.message : 'Could not book class');
      return false;
    } finally {
      actionPending.current = false;
      setBusyId(null);
    }
  };

  const handleCancel = async (bookingId: string) => {
    if (!online) { toast.error("You're offline. Reconnect to cancel a booking."); return; }
    if (actionPending.current) return;
    actionPending.current = true;
    setBusyId(bookingId);
    try {
      const { data, error } = await withTimeout(supabase.rpc('cancel_booking_atomic', { _booking_id: bookingId, _environment: env }));
      if (error) { toast.error(error.message); return; }
      const res = data as { refunded_credits?: number } | null;
      toast.success(res?.refunded_credits ? 'Booking cancelled and credit refunded' : 'Booking cancelled');
      flushQueuedMessages();
      void load();
    } catch (cause) {
      if (isTimeoutError(cause)) toast.error(cause.message, { action: { label: 'Retry', onClick: () => void handleCancel(bookingId) } });
      else toast.error(cause instanceof Error ? cause.message : 'Could not cancel booking');
    } finally {
      actionPending.current = false;
      setBusyId(null);
    }
  };

  const handleLeaveWaitlist = async (waitlistId: string) => {
    if (!online) { toast.error("You're offline. Reconnect to update the waitlist."); return; }
    if (actionPending.current) return;
    actionPending.current = true;
    setBusyId(waitlistId);
    try {
      const { error } = await withTimeout(supabase.from('waitlist').delete().eq('id', waitlistId));
      if (error) { toast.error(error.message); return; }
      toast.success('Removed from waitlist');
      void load();
    } catch (cause) {
      if (isTimeoutError(cause)) toast.error(cause.message, { action: { label: 'Retry', onClick: () => void handleLeaveWaitlist(waitlistId) } });
      else toast.error(cause instanceof Error ? cause.message : 'Could not leave waitlist');
    } finally {
      actionPending.current = false;
      setBusyId(null);
    }
  };

  const now = Date.now();
  const upcoming = bookings.filter(b => b.status === 'confirmed' && b.class_schedules && new Date(b.class_schedules.start_time).getTime() >= now);
  const past = bookings.filter(b => b.status !== 'confirmed' || !b.class_schedules || new Date(b.class_schedules.start_time).getTime() < now);
  const bookedScheduleIds = new Set(upcoming.map(b => b.schedule_id));
  const waitlistedIds = new Set(waitlist.map(w => w.schedule_id));

  const dayClasses = upcomingClasses.filter(cls => studioDateKey(cls.start_time) === classDate.date);
  const counts = upcomingClasses.reduce<Record<string, number>>((totals, cls) => { const key = studioDateKey(cls.start_time); totals[key] = (totals[key] ?? 0) + 1; return totals; }, {});

  return (
    <>
      <SEO title="My Bookings" description="View and manage your upcoming class reservations at Drake Fitness." canonical="https://www.drake.fitness/member/bookings" />

        <div className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="flex items-center justify-between gap-3"><h1 className="font-hero text-3xl md:text-4xl uppercase">Classes</h1><Button asChild variant="ghost" className="h-11 text-sm normal-case tracking-normal"><Link to="/member/billing"><Wallet />Credits</Link></Button></div>
              <p className="text-sm text-muted-foreground mt-1">Book up to 30 days ahead, closing 15 minutes before class.</p>
            </div>
          </div>

          <Tabs value={view} onValueChange={setView}>
            <TabsList className="grid h-auto w-full grid-cols-3"><TabsTrigger className="min-h-11" value="schedule">Schedule</TabsTrigger><TabsTrigger className="min-h-11" value="bookings">My bookings{upcoming.length + waitlist.length > 0 ? ` (${upcoming.length + waitlist.length})` : ''}</TabsTrigger><TabsTrigger className="min-h-11" value="history">History</TabsTrigger></TabsList>
          </Tabs>
          {view === 'schedule' && <ClassWeekStrip {...classDate} minDate={today} maxDate={maxDate} counts={counts} loading={loading} />}

          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>
          ) : (
            <>
              {view === 'bookings' && <section className="space-y-3">
                <h2 className="font-hero text-xl uppercase">Upcoming Reservations</h2>
                {upcoming.length === 0 ? (
                  <Card className="shadow-card text-foreground">
                    <CardContent className="py-8 text-center">
                      <CardTitle className="text-lg mb-1">No Upcoming Bookings</CardTitle>
                      <CardDescription>No reservations yet.</CardDescription>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-3">
                    {upcoming.map(b => (
                      <Card key={b.id} className="shadow-card text-foreground">
                        <CardContent className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <p className="font-semibold">{b.class_schedules?.classes?.class_types?.name ?? 'Studio Class'}</p>
                            <p className="text-sm text-muted-foreground flex items-center gap-2 mt-1">
                              <Calendar className="h-4 w-4" />
                              {b.class_schedules ? formatClassStart(b.class_schedules.start_time) : ''}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {b.class_schedules && (
                              <Button variant="ghost" size="sm" onClick={() => { const cls = b.class_schedules; if (!cls) return; downloadClassIcs({ uid: b.id, title: `${cls.classes?.class_types?.name ?? 'Class'} — Drake Fitness`, start: cls.start_time, end: cls.end_time, location: cls.classes?.is_online ? 'Zoom (online)' : STUDIO_ADDRESS }); }}>
                                Add to calendar
                              </Button>
                            )}
                            <Button variant="outline" size="sm" disabled={!online || Boolean(busyId)} loading={busyId === b.id} loadingText="Cancelling…" onClick={() => handleCancel(b.id)}>
                              {!online ? 'Offline' : 'Cancel Booking'}
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </section>}

              {view === 'bookings' && waitlist.length > 0 && (
                <section className="space-y-3">
                  <h2 className="font-hero text-xl uppercase">Waitlist</h2>
                  <div className="grid gap-3">
                    {waitlist.map(w => (
                      <Card key={w.id} className="shadow-card text-foreground">
                        <CardContent className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-semibold">{w.class_schedules?.classes?.class_types?.name ?? 'Studio Class'}</p>
                              <Badge variant="secondary">Position #{w.position}</Badge>
                            </div>
                            <p className="text-sm text-muted-foreground mt-1">
                              {w.class_schedules ? formatClassStart(w.class_schedules.start_time) : ''}
                            </p>
                          </div>
                          <Button variant="ghost" size="sm" disabled={!online || Boolean(busyId)} loading={busyId === w.id} loadingText="Leaving…" onClick={() => handleLeaveWaitlist(w.id)}>
                            {!online ? 'Offline' : 'Leave Waitlist'}
                          </Button>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </section>
              )}

              {view === 'schedule' && <section className="space-y-3">
                <h2 className="font-hero text-xl uppercase">{formatStudio(new Date(`${classDate.date}T17:00:00Z`), { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
                {dayClasses.length === 0 ? (
                  <Card className="shadow-card text-foreground">
                    <CardContent className="py-8 text-center text-muted-foreground">
                      No upcoming classes on this day.
                      {upcomingClasses.length === 0 && <div className="mt-3"><Link to="/schedule" className="text-sm underline">See the full public schedule</Link></div>}
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-3">
                    {dayClasses.map(cls => {
                      const booked = cls.booked_count ?? 0;
                      const full = booked >= cls.capacity;
                      const open = cls.status === 'scheduled' && bookingWithinWindow(new Date(cls.start_time), new Date());
                      const alreadyBooked = bookedScheduleIds.has(cls.id);
                      const onWaitlist = waitlistedIds.has(cls.id);
                      return (
                        <Card
                          key={cls.id}
                          className="shadow-card text-foreground"
                        >
                          <CardContent className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1">
                              <Button variant="link" className="h-auto justify-start whitespace-normal p-0 text-left normal-case tracking-normal" onClick={() => setSelectedClass(cls)} aria-label={`Class details: ${cls.classes?.class_types?.name ?? 'Studio Class'}`} >{cls.classes?.class_types?.name ?? 'Studio Class'}</Button>
                              {cls.instructor_name && <Badge variant="outline">{cls.instructor_name}</Badge>}
                              <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                                <span className="flex items-center gap-1"><Clock className="h-4 w-4" />{formatClassRange(cls.start_time, cls.end_time)}</span>
                                <span className="flex items-center gap-1"><Users className="h-4 w-4" />{cls.capacity > 0 ? `${booked}/${cls.capacity} booked` : 'Capacity pending'}</span>
                                <span className="flex items-center gap-1">{cls.classes?.is_online ? <Monitor className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}{cls.classes?.is_online ? 'Zoom · Online' : cls.classes?.location || 'Drake Fitness Studio'}</span>
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant={full ? 'secondary' : 'default'}
                              disabled={!online || !open || alreadyBooked || onWaitlist || Boolean(busyId)}
                              loading={busyId === cls.id} loadingText={full ? "Joining…" : "Booking…"}
                              onClick={(e) => { e.stopPropagation(); void handleBook(cls.id); }}
                            >
                              {!online ? 'Offline' : alreadyBooked ? 'Booked' : onWaitlist ? 'Waitlisted' : !open ? cls.status === 'pending_capacity' ? 'Opening Soon' : 'Closed' : full ? 'Join Waitlist' : 'Book Spot'}
                            </Button>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </section>}

              <Drawer open={!!selectedClass} onOpenChange={(isOpen) => { if (!isOpen) setSelectedClass(null); }}>
                <DrawerContent>
                  {selectedClass && (() => {
                    const booked = selectedClass.booked_count ?? 0;
                    const full = booked >= selectedClass.capacity;
                    const open = selectedClass.status === 'scheduled' && bookingWithinWindow(new Date(selectedClass.start_time), new Date());
                    const alreadyBooked = bookedScheduleIds.has(selectedClass.id);
                    const onWaitlist = waitlistedIds.has(selectedClass.id);
                    return (
                      <div className="mx-auto w-full max-w-lg">
                        <DrawerHeader>
                          <DrawerTitle className="font-hero text-2xl uppercase">
                            {selectedClass.classes?.class_types?.name ?? 'Studio Class'}
                          </DrawerTitle>
                          <DrawerDescription>
                            {selectedClass.instructor_name ? `Led by ${selectedClass.instructor_name}` : 'Drake Fitness Instructor'}
                          </DrawerDescription>
                        </DrawerHeader>
                        <div className="px-4 pb-2 space-y-3 text-sm">
                          <div className="flex items-center gap-2 text-foreground">
                            <Clock className="h-4 w-4 text-primary shrink-0" />
                            <span>
                              {formatClassRange(selectedClass.start_time, selectedClass.end_time)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-foreground">
                            {selectedClass.classes?.is_online ? <Monitor className="h-4 w-4 text-primary shrink-0" /> : <MapPin className="h-4 w-4 text-primary shrink-0" />}
                            <span>{selectedClass.classes?.is_online ? 'Zoom · Online Class' : selectedClass.classes?.location || '95 Tall Oak Ave, Suite 102, Charleston, SC 29407'}</span>
                          </div>
                          <div className="flex items-center gap-2 text-foreground">
                            <Users className="h-4 w-4 text-primary shrink-0" />
                            <span>{selectedClass.capacity > 0 ? `${booked} of ${selectedClass.capacity} spots reserved` : 'Capacity pending'}</span>
                          </div>
                        </div>
                        <DrawerFooter>
                          <Button
                            variant={full ? 'secondary' : 'default'}
                            disabled={!online || !open || alreadyBooked || onWaitlist || Boolean(busyId)}
                            loading={busyId === selectedClass.id} loadingText={full ? "Joining…" : "Booking…"}
                            onClick={async () => {
                              const booked = await handleBook(selectedClass.id);
                              if (booked) setSelectedClass(null);
                            }}
                          >
                            {alreadyBooked ? 'Already Booked' : onWaitlist ? 'On Waitlist' : !open ? selectedClass.status === 'pending_capacity' ? 'Opening Soon' : 'Booking Closed' : full ? 'Join Waitlist' : 'Confirm Booking'}
                          </Button>
                          <DrawerClose asChild>
                            <Button variant="outline">Close</Button>
                          </DrawerClose>
                        </DrawerFooter>
                      </div>
                    );
                  })()}
                </DrawerContent>
              </Drawer>

              {view === 'history' && <section className="space-y-3">
                <h2 className="font-hero text-xl uppercase">Past &amp; Cancelled Classes</h2>
                {past.length === 0 ? (
                  <Card className="shadow-card text-foreground"><CardContent className="py-6 text-center text-muted-foreground">No class history yet.</CardContent></Card>
                ) : (
                  <div className="grid gap-2">
                    {past.slice(0, historyLimit).map(b => (
                      <Card key={b.id} className="shadow-card text-foreground">
                        <CardContent className="py-3 flex items-center justify-between text-sm">
                          <div>
                            <p className="font-medium">{b.class_schedules?.classes?.class_types?.name ?? 'Studio Class'}</p>
                            <p className="text-muted-foreground">{b.class_schedules ? formatStudio(b.class_schedules.start_time, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}</p>
                          </div>
                          <Badge variant={b.checked_in ? 'default' : 'outline'} className="gap-1">
                            {b.checked_in && <CheckCircle2 className="h-3.5 w-3.5" />}
                            {b.checked_in ? 'Checked In' : b.status === 'no_show' ? 'Missed' : b.status === 'cancelled' ? 'Cancelled' : 'Not marked'}
                          </Badge>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
                {(past.length > historyLimit || hasOlderBookings) && <Button variant="outline" loading={loadingHistory} loadingText="Loading…" onClick={() => void showMoreHistory()}>Show more</Button>}
              </section>}
            </>
          )}
        </div>

    </>
  );
}
