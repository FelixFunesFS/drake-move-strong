import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, QrCode, XCircle } from 'lucide-react';
import { SEO } from '@/components/SEO';
import { AttendanceProgress } from '@/components/member/AttendanceProgress';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';
import { formatClassTime } from '@/lib/studioTime';

type Result = { state: 'idle' | 'working' } | { state: 'done'; already: boolean; className: string; start: string } | { state: 'failed'; message: string };

/** Members land here by scanning the QR code posted at the studio; the code in the link proves they are on site. */
export default function MemberCheckIn() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const code = params.get('c');
  const [result, setResult] = useState<Result>({ state: code ? 'working' : 'idle' });
  const attempted = useRef(false);

  useEffect(() => {
    if (!user || !code || attempted.current) return;
    attempted.current = true;
    void supabase.rpc('self_checkin', { _code: code }).then(({ data, error }) => {
      if (error) { setResult({ state: 'failed', message: error.message }); return; }
      const row = data as { outcome: string; class_name: string; start_time: string };
      setResult({ state: 'done', already: row.outcome === 'already_checked_in', className: row.class_name, start: row.start_time });
      if (row.outcome === 'already_checked_in') return;
      // A short buzz where the phone supports it, and the class count and streak update straight away.
      navigator.vibrate?.(40);
      void queryClient.invalidateQueries({ queryKey: ['attendance-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['member-home'] });
    });
  }, [user, code, queryClient]);

  return (
    <>
      <SEO title="Class Check-In" description="Check in to your Drake Fitness class." />

        <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-5 text-center" aria-live="polite">
          {result.state === 'working' && <><Loader2 className="h-12 w-12 animate-spin text-primary" /><p className="text-lg">Checking you in…</p></>}
          {result.state === 'done' && (
            <>
              <CheckCircle2 className="h-20 w-20 text-success" />
              <h1 className="font-hero text-3xl uppercase">{result.already ? "You're already checked in" : "You're checked in"}</h1>
              <p className="text-muted-foreground">{result.className} · {formatClassTime(result.start)} ET. Have a great class!</p>
              <AttendanceProgress className="w-full" />
              <Button asChild variant="outline"><Link to="/member/dashboard">Back to home</Link></Button>
            </>
          )}
          {result.state === 'failed' && (
            <>
              <XCircle className="h-16 w-16 text-destructive" />
              <h1 className="font-hero text-2xl uppercase">Couldn't check you in</h1>
              <p role="alert" className="text-muted-foreground">{result.message}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild><Link to="/member/bookings">View my bookings</Link></Button>
                <Button asChild variant="outline"><Link to="/member/dashboard">Home</Link></Button>
              </div>
              <p className="text-sm text-muted-foreground">Your coach can also check you in from the class roster.</p>
            </>
          )}
          {result.state === 'idle' && (
            <>
              <QrCode className="h-16 w-16 text-primary" />
              <h1 className="font-hero text-3xl uppercase">Check in at the studio</h1>
              <p className="text-muted-foreground">Open your phone camera and scan the Drake Fitness QR code posted by the studio door. Check-in opens 30 minutes before your booked class.</p>
              <Button asChild variant="outline"><Link to="/member/bookings">View my bookings</Link></Button>
            </>
          )}
        </div>

    </>
  );
}
