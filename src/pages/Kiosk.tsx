import { useEffect, useMemo, useState } from 'react';
import OfflineNotice from '@/components/OfflineNotice';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, Loader2, LogOut, Monitor, Search } from 'lucide-react';
import { toast } from 'sonner';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { formatClassTime, formatStudio } from '@/lib/studioTime';
import { BrandWordmark } from "@/components/BrandWordmark";

interface KioskRow {
  schedule_id: string; class_name: string; start_time: string; end_time: string; is_online: boolean;
  instructor_name: string | null; capacity: number; booking_id: string | null; display_name: string | null; checked_in: boolean; booking_status: string | null;
}

/** Front-desk tablet: today's classes with names only, large targets, no billing or health data. */
export default function Kiosk() {
  const { signOut } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => { const timer = setInterval(() => setClock(new Date()), 30_000); return () => clearInterval(timer); }, []);

  const roster = useQuery({
    queryKey: ['kiosk-roster'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('kiosk_roster');
      if (error) throw error;
      return (data ?? []) as KioskRow[];
    },
  });

  const mark = useMutation({
    mutationFn: async (row: KioskRow) => {
      const { error } = await supabase.rpc('set_booking_attendance', { _booking_id: row.booking_id!, _state: row.checked_in ? 'reset' : 'checked_in', _method: 'kiosk' });
      if (error) throw error;
      return row;
    },
    onSuccess: row => { toast.success(row.checked_in ? `Check-in undone for ${row.display_name}` : `${row.display_name} is checked in`); void queryClient.invalidateQueries({ queryKey: ['kiosk-roster'] }); },
    onError: (error: Error) => toast.error(error.message),
  });

  const sessions = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const grouped = new Map<string, { info: KioskRow; members: KioskRow[] }>();
    for (const row of roster.data ?? []) {
      const entry = grouped.get(row.schedule_id) ?? { info: row, members: [] };
      if (row.booking_id && (!needle || row.display_name?.toLowerCase().includes(needle))) entry.members.push(row);
      grouped.set(row.schedule_id, entry);
    }
    return [...grouped.values()];
  }, [roster.data, search]);

  return (
    <>
      <SEO title="Front Desk Check-In" description="Drake Fitness studio check-in." />
      <div className="member-shell min-h-dvh bg-background text-foreground">
        <header className="sticky top-0 z-30 border-b bg-background/95 px-4 py-3 backdrop-blur-xl sm:px-8">
          <div className="mx-auto flex max-w-5xl items-center gap-4">
            <BrandWordmark alt="Drake Fitness" className="w-32 sm:w-40" />
            <div className="ml-auto text-right">
              <p className="font-hero text-2xl leading-none">{formatClassTime(clock)}</p>
              <p className="text-xs text-muted-foreground">{formatStudio(clock, { weekday: 'long', month: 'short', day: 'numeric' })}</p>
            </div>
            <Button variant="ghost" size="icon" aria-label="Sign out of the front desk" onClick={signOut} className="h-12 w-12"><LogOut /></Button>
          </div>
        </header>

        <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-8">
          <OfflineNotice action="Check-in" />
          <div>
            <h1 className="font-hero text-3xl uppercase sm:text-4xl">Class Check-In</h1>
            <p className="mt-1 text-muted-foreground">Tap your name to check in. Tap again to undo.</p>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Find your name" aria-label="Find your name" className="h-14 rounded-xl bg-muted pl-12 text-lg" />
          </div>

          {roster.isLoading && <div className="flex justify-center py-16"><Loader2 className="h-10 w-10 animate-spin text-primary" aria-label="Loading today's classes" /></div>}
          {roster.isError && <p role="alert" className="rounded-xl border border-destructive p-5 text-destructive">{(roster.error as Error).message}</p>}
          {roster.data && sessions.length === 0 && <p className="rounded-xl bg-muted p-8 text-center text-muted-foreground">No classes are scheduled today.</p>}

          {sessions.map(({ info, members }) => {
            const all = (roster.data ?? []).filter(row => row.schedule_id === info.schedule_id && row.booking_id);
            const arrived = all.filter(row => row.checked_in).length;
            return (
              <section key={info.schedule_id} aria-labelledby={`class-${info.schedule_id}`} className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-2 border-b pb-2">
                  <h2 id={`class-${info.schedule_id}`} className="font-hero text-2xl uppercase">
                    {formatClassTime(info.start_time)} · {info.class_name}
                    {info.is_online && <Monitor className="ml-2 inline h-5 w-5 text-muted-foreground" aria-label="Zoom class" />}
                  </h2>
                  <p className="text-sm text-muted-foreground">{info.instructor_name ? `${info.instructor_name} · ` : ''}{arrived}/{all.length} checked in</p>
                </div>
                {members.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{all.length === 0 ? 'No one is booked for this class yet.' : 'No names match your search in this class.'}</p>
                ) : (
                  <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {members.map(row => (
                      <li key={row.booking_id}>
                        <button
                          type="button"
                          disabled={mark.isPending}
                          aria-pressed={row.checked_in}
                          onClick={() => mark.mutate(row)}
                          className={cn('flex min-h-16 w-full items-center gap-3 rounded-xl px-4 text-left text-lg font-semibold transition-colors',
                            row.checked_in ? 'bg-accent text-accent-foreground' : 'bg-card text-foreground')}
                        >
                          {row.checked_in ? <CheckCircle2 className="h-6 w-6 shrink-0" /> : <Circle className="h-6 w-6 shrink-0 text-muted-foreground" />}
                          <span className="truncate">{row.display_name}</span>
                          <span className="ml-auto text-xs font-normal">{row.checked_in ? 'Checked in' : row.booking_status === 'no_show' ? 'Marked missed' : 'Tap to check in'}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </main>
      </div>
    </>
  );
}
