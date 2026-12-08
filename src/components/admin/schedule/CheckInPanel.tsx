import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeCanvas } from 'qrcode.react';
import { Download, Loader2, RefreshCw, Tablet } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { supabase } from '@/integrations/supabase/client';
import JoinLinksCard from './JoinLinksCard';

const MEMBER_APP = 'https://www.drake.fitness';

export default function CheckInPanel() {
  const queryClient = useQueryClient();
  const poster = useRef<HTMLDivElement>(null);
  const [confirmCode, setConfirmCode] = useState(false);
  const [pendingSource, setPendingSource] = useState<'punchpass' | 'native' | null>(null);
  const [minutes, setMinutes] = useState(30);
  const [weeks, setWeeks] = useState(6);

  const settings = useQuery({
    queryKey: ['schedule-settings'],
    queryFn: async () => {
      const [ops, app] = await Promise.all([
        supabase.from('ops_settings').select('checkin_code').eq('id', 1).single(),
        supabase.from('app_settings').select('public_schedule_source,self_checkin_opens_minutes,session_generation_weeks').eq('id', 1).single(),
      ]);
      if (ops.error) throw ops.error;
      if (app.error) throw app.error;
      return { code: ops.data.checkin_code, ...app.data };
    },
  });
  useEffect(() => { if (settings.data) { setMinutes(settings.data.self_checkin_opens_minutes); setWeeks(settings.data.session_generation_weeks); } }, [settings.data]);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['schedule-settings'] });

  const regenerate = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('ops_settings').update({ checkin_code: crypto.randomUUID().replace(/-/g, '') }).eq('id', 1); if (error) throw error; },
    onSuccess: () => { toast.success('New check-in code created. Print and post the new QR code.'); setConfirmCode(false); void refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });
  const saveApp = useMutation({
    mutationFn: async (patch: { public_schedule_source?: 'punchpass' | 'native'; self_checkin_opens_minutes?: number; session_generation_weeks?: number }) => {
      const { error } = await supabase.from('app_settings').update(patch).eq('id', 1);
      if (error) throw error;
    },
    onSuccess: () => { toast.success('Saved'); setPendingSource(null); void refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });

  if (settings.isLoading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading settings" /></div>;
  if (settings.isError || !settings.data) return <p role="alert" className="text-destructive">{(settings.error as Error)?.message ?? 'Settings unavailable'}</p>;
  const link = `${MEMBER_APP}/member/checkin?c=${settings.data.code}`;
  const download = () => {
    const canvas = poster.current?.querySelector('canvas');
    if (!canvas) return;
    const anchor = document.createElement('a');
    anchor.href = canvas.toDataURL('image/png');
    anchor.download = 'drake-fitness-check-in-qr.png';
    anchor.click();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Studio QR check-in</CardTitle><CardDescription>Post this by the door. Members scan it with their phone camera to check in to the class they booked, starting {settings.data.self_checkin_opens_minutes} minutes before class.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div ref={poster} className="mx-auto w-fit rounded-xl border bg-white p-5 text-center">
            <QRCodeCanvas value={link} size={640} marginSize={2} level="M" style={{ width: 220, height: 220 }} />
            <p className="mt-3 font-hero text-lg uppercase text-drake-dark">Scan to check in</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" onClick={download}><Download className="h-4 w-4" />Download QR image</Button>
            <Button variant="ghost" onClick={() => setConfirmCode(true)}><RefreshCw className="h-4 w-4" />New code</Button>
          </div>
          <form className="flex items-end gap-3 border-t pt-4" onSubmit={event => { event.preventDefault(); saveApp.mutate({ self_checkin_opens_minutes: minutes }); }}>
            <div className="flex-1 space-y-1.5"><Label htmlFor="checkin-window">Check-in opens (minutes before class)</Label><Input id="checkin-window" type="number" min={5} max={120} value={minutes} onChange={event => setMinutes(Number(event.target.value))} /></div>
            <Button loading={saveApp.isPending} loadingText="Saving…" type="submit" variant="outline" disabled={saveApp.isPending || minutes === settings.data.self_checkin_opens_minutes}>Save</Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle>Front-desk tablet</CardTitle><CardDescription>A names-only screen for today’s classes. Sign the tablet in with a Front desk account so it has no access to billing or health notes.</CardDescription></CardHeader>
          <CardContent><Button asChild variant="outline"><Link to="/kiosk"><Tablet className="h-4 w-4" />Open check-in screen</Link></Button></CardContent>
        </Card>

        <JoinLinksCard />

        <Card>
          <CardHeader><CardTitle>Public schedule page</CardTitle><CardDescription>Choose where drake.fitness/schedule and the “today’s classes” banner read classes from. Switch to this app at cutover, once members are booking here.</CardDescription></CardHeader>
          <CardContent>
            <RadioGroup value={settings.data.public_schedule_source} onValueChange={value => setPendingSource(value as 'punchpass' | 'native')} className="gap-3">
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3"><RadioGroupItem value="punchpass" className="mt-1" /><span><span className="block font-medium">PunchPass</span><span className="text-sm text-muted-foreground">Visitors book in the PunchPass window. Current setting until cutover.</span></span></label>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3"><RadioGroupItem value="native" className="mt-1" /><span><span className="block font-medium">This app</span><span className="text-sm text-muted-foreground">Shows the classes on the Sessions tab with live spots left; booking opens the member app.</span></span></label>
            </RadioGroup>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recurring schedule length</CardTitle><CardDescription>How far ahead sessions are generated from recurring classes (4–8 weeks). Members can book 30 days ahead.</CardDescription></CardHeader>
          <CardContent>
            <form className="flex items-end gap-3" onSubmit={event => { event.preventDefault(); saveApp.mutate({ session_generation_weeks: weeks }); }}>
              <div className="flex-1 space-y-1.5"><Label htmlFor="generation-weeks">Weeks ahead</Label><Input id="generation-weeks" type="number" min={4} max={8} value={weeks} onChange={event => setWeeks(Number(event.target.value))} /></div>
              <Button loading={saveApp.isPending} loadingText="Saving…" type="submit" variant="outline" disabled={saveApp.isPending || weeks === settings.data.session_generation_weeks}>Save</Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog open={confirmCode} onOpenChange={setConfirmCode} title="Create a new check-in code?" description="The QR code posted at the studio stops working immediately. Download and post the new one right after."
        confirmLabel="Create new code" destructive busy={regenerate.isPending} onConfirm={() => regenerate.mutate()} />
      <ConfirmDialog open={Boolean(pendingSource) && pendingSource !== settings.data.public_schedule_source} onOpenChange={open => { if (!open) setPendingSource(null); }}
        title={pendingSource === 'native' ? 'Switch the public schedule to this app?' : 'Switch the public schedule back to PunchPass?'}
        description={pendingSource === 'native'
          ? 'The public schedule will show classes from the Sessions tab and send visitors to the member app to book. PunchPass booking links disappear from the schedule page. You can switch back at any time.'
          : 'The public schedule will show the PunchPass classes and booking window again.'}
        confirmLabel={pendingSource === 'native' ? 'Use this app' : 'Use PunchPass'} busy={saveApp.isPending} onConfirm={() => pendingSource && saveApp.mutate({ public_schedule_source: pendingSource })} />
    </div>
  );
}
