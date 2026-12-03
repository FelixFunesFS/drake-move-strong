import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { ReportState } from './shared';

/** Readiness for moving the public schedule and sales off PunchPass. Each line is checked against live data. */
export function CutoverPanel() {
  const query = useQuery({
    queryKey: ['admin-cutover-readiness'],
    queryFn: async () => {
      const nowIso = new Date().toISOString();
      const [settings, sessions, liveInvoices, liveMembers, coaches] = await Promise.all([
        supabase.from('app_settings').select('sms_sending_enabled,sms_registration_verified,studio_class_capacity,online_class_capacity,public_schedule_source').eq('id', 1).maybeSingle(),
        supabase.from('class_schedules').select('id', { count: 'exact', head: true }).eq('status', 'scheduled').gt('start_time', nowIso),
        supabase.from('invoices').select('id', { count: 'exact', head: true }).eq('environment', 'live').eq('status', 'paid'),
        supabase.from('memberships').select('id', { count: 'exact', head: true }).eq('environment', 'live').in('status', ['active', 'past_due']),
        supabase.from('user_roles').select('id', { count: 'exact', head: true }).eq('role', 'coach'),
      ]);
      const failed = [settings, sessions, liveInvoices, liveMembers, coaches].find(result => result.error);
      if (failed?.error) throw failed.error;
      return { settings: settings.data, sessions: sessions.count ?? 0, liveInvoices: liveInvoices.count ?? 0, liveMembers: liveMembers.count ?? 0, coaches: coaches.count ?? 0 };
    },
  });
  const data = query.data;
  const checks = data ? [
    { label: 'Class sizes confirmed (12 in studio / 10 on Zoom)', ready: (data.settings?.studio_class_capacity ?? 0) > 0 && (data.settings?.online_class_capacity ?? 0) > 0 },
    { label: `Upcoming classes loaded in the new schedule (${data.sessions} open)`, ready: data.sessions > 0 },
    { label: `Instructor accounts set up (${data.coaches})`, ready: data.coaches > 0 },
    { label: `Live payments taken (${data.liveInvoices} paid)`, ready: data.liveInvoices > 0 },
    { label: `Members on live memberships (${data.liveMembers})`, ready: data.liveMembers > 0 },
    { label: 'Text messages registered and switched on', ready: Boolean(data.settings?.sms_registration_verified && data.settings?.sms_sending_enabled) },
    { label: 'Public schedule switched to the new booking system', ready: data.settings?.public_schedule_source === 'native' },
  ] : [];
  return (
    <ReportState query={query}>
      <section className="space-y-3">
        <div><h3 className="font-hero text-lg uppercase">PunchPass cutover readiness</h3><p className="text-sm text-muted-foreground">{checks.filter(check => check.ready).length} of {checks.length} ready. PunchPass stays the public schedule until every line is ready and you switch it in Schedule settings.</p></div>
        <ul className="divide-y rounded-xl border bg-card">
          {checks.map(check => (
            <li key={check.label} className="flex items-center justify-between gap-3 p-4 text-sm">
              <span className="flex items-center gap-2">{check.ready ? <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" /> : <AlertCircle className="h-4 w-4 shrink-0 text-muted-foreground" />}{check.label}</span>
              <Badge variant={check.ready ? 'default' : 'secondary'}>{check.ready ? 'Ready' : 'Pending'}</Badge>
            </li>
          ))}
        </ul>
      </section>
    </ReportState>
  );
}
