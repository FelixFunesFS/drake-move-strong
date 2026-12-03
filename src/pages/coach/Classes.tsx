import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/LazyAuthContext';
import { SEO } from '@/components/SEO';
import CoachLayout from '@/components/coach/CoachLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Loader2, Calendar, Users, Clock, MapPin, CheckCircle2 } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';

interface ScheduledClass {
  id: string;
  start_time: string;
  end_time: string;
  capacity: number;
  booked_count: number;
  status: string;
  class_name: string;
  badge_label: string;
  location: string;
}

interface RosterEntry {
  id: string;
  user_id: string;
  status: string | null;
  checked_in: boolean | null;
  member_name: string;
}

export default function CoachClasses() {
  const { user } = useAuth();
  const [classes, setClasses] = useState<ScheduledClass[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [roster, setRoster] = useState<Record<string, RosterEntry[]>>({});
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      fetchClasses();
    }
  }, [user]);

  const fetchClasses = async () => {
    try {
      const { data } = await supabase
        .from('class_schedules')
        .select(`
          id, start_time, end_time, capacity, booked_count, status,
          classes!inner(coach_id, location, class_types!inner(name, badge_label))
        `)
        .eq('classes.coach_id', user?.id)
        .gte('start_time', new Date().toISOString())
        .order('start_time')
        .limit(50);

      const formattedClasses = (data || []).map((c: any) => ({
        id: c.id,
        start_time: c.start_time,
        end_time: c.end_time,
        capacity: c.capacity,
        booked_count: c.booked_count,
        status: c.status,
        class_name: c.classes.class_types.name,
        badge_label: c.classes.class_types.badge_label,
        location: c.classes.location || 'Drake Fitness Studio',
      }));

      setClasses(formattedClasses);
    } catch (error) {
      console.error('Error fetching classes:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleRoster = async (scheduleId: string) => {
    if (expandedId === scheduleId) { setExpandedId(null); return; }
    setExpandedId(scheduleId);
    const { data: bookingRows } = await supabase
      .from('bookings')
      .select('id,user_id,status,checked_in')
      .eq('schedule_id', scheduleId)
      .in('status', ['confirmed', 'completed']);
    const ids = (bookingRows ?? []).map(r => r.user_id);
    const { data: profiles } = ids.length
      ? await supabase.from('profiles').select('id,first_name,last_name,email').in('id', ids)
      : { data: [] };
    const byId = new Map((profiles ?? []).map(p => [p.id, `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || p.email]));
    setRoster(prev => ({
      ...prev,
      [scheduleId]: (bookingRows ?? []).map(r => ({
        id: r.id,
        user_id: r.user_id,
        status: r.status,
        checked_in: r.checked_in,
        member_name: byId.get(r.user_id) ?? 'Member',
      })),
    }));
  };

  const handleCheckIn = async (scheduleId: string, entry: RosterEntry) => {
    setBusyBookingId(entry.id);
    const nextState = !entry.checked_in;
    const { error } = await supabase.rpc('checkin_booking_atomic', { _booking_id: entry.id, _checked_in: nextState });
    setBusyBookingId(null);
    if (error) { toast.error(error.message); return; }
    toast.success(nextState ? `${entry.member_name} checked in` : `Check-in undone for ${entry.member_name}`);
    setRoster(prev => ({
      ...prev,
      [scheduleId]: (prev[scheduleId] ?? []).map(r => r.id === entry.id ? { ...r, checked_in: nextState } : r),
    }));
  };

  // Group classes by date
  const classesByDate = classes.reduce((acc, cls) => {
    const date = format(new Date(cls.start_time), 'yyyy-MM-dd');
    if (!acc[date]) acc[date] = [];
    acc[date].push(cls);
    return acc;
  }, {} as Record<string, ScheduledClass[]>);

  if (isLoading) {
    return (
      <CoachLayout>
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </CoachLayout>
    );
  }

  return (
    <>
      <SEO 
        title="My Classes" 
        description="View your scheduled classes."
      />
      
      <CoachLayout>
        <div className="space-y-6">
          <div>
            <h1 className="font-hero text-3xl md:text-4xl uppercase">My Classes</h1>
            <p className="text-muted-foreground mt-1">
              {classes.length} upcoming class{classes.length !== 1 ? 'es' : ''}
            </p>
          </div>

          {/* Classes by Date */}
          <div className="space-y-6">
            {Object.keys(classesByDate).length === 0 ? (
              <Card className="shadow-card">
                <CardContent className="py-12 text-center">
                  <Calendar className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No upcoming classes assigned to you</p>
                  <p className="text-sm text-muted-foreground mt-2">
                    Contact an admin to be assigned as coach for classes.
                  </p>
                </CardContent>
              </Card>
            ) : (
              Object.entries(classesByDate).map(([date, dayClasses]) => (
                <div key={date}>
                  <h3 className="font-hero text-lg uppercase mb-3">
                    {format(new Date(date), 'EEEE, MMMM d')}
                  </h3>
                  <div className="grid gap-3">
                    {dayClasses.map((cls) => (
                      <Card key={cls.id} className="shadow-card">
                        <CardContent className="py-4">
                          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                            <div className="flex-1">
                              <div className="flex items-center gap-3 mb-2">
                                <p className="font-semibold text-lg">{cls.class_name}</p>
                                <Badge variant="secondary">{cls.badge_label}</Badge>
                              </div>
                              <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Clock className="h-4 w-4" />
                                  {format(new Date(cls.start_time), 'h:mm a')} - {format(new Date(cls.end_time), 'h:mm a')}
                                </span>
                                <span className="flex items-center gap-1">
                                  <Users className="h-4 w-4" />
                                  {cls.booked_count}/{cls.capacity} booked
                                </span>
                                <span className="flex items-center gap-1">
                                  <MapPin className="h-4 w-4" />
                                  {cls.location}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge 
                                variant={cls.booked_count >= cls.capacity ? 'destructive' : 'outline'}
                              >
                                {cls.booked_count >= cls.capacity 
                                  ? 'Full' 
                                  : `${cls.capacity - cls.booked_count} spots left`}
                              </Badge>
                              <Button size="sm" variant="outline" onClick={() => toggleRoster(cls.id)}>
                                {expandedId === cls.id ? 'Hide Roster' : 'Check-in Roster'}
                              </Button>
                            </div>
                          </div>
                          {expandedId === cls.id && (
                            <div className="mt-4 pt-4 border-t space-y-2">
                              {(roster[cls.id] ?? []).length === 0 ? (
                                <p className="text-sm text-muted-foreground">No members booked for this class yet.</p>
                              ) : (
                                (roster[cls.id] ?? []).map(entry => (
                                  <div key={entry.id} className="flex items-center justify-between text-sm py-1">
                                    <span className="font-medium">{entry.member_name}</span>
                                    <Button
                                      size="sm"
                                      variant={entry.checked_in ? 'default' : 'outline'}
                                      disabled={busyBookingId === entry.id}
                                      onClick={() => handleCheckIn(cls.id, entry)}
                                      className="gap-1.5"
                                    >
                                      <CheckCircle2 className="h-4 w-4" />
                                      {entry.checked_in ? 'Checked In' : 'Check In'}
                                    </Button>
                                  </div>
                                ))
                              )}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </CoachLayout>
    </>
  );
}
