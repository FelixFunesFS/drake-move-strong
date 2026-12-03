import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { ReportState } from '@/components/admin/reports/shared';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';

/** Readiness for moving the public schedule and sales off PunchPass. Every line is read from live data, never ticked by hand. */
export function ChecklistPanel() {
  const query = useQuery({
    queryKey: ['admin-cutover-readiness'],
    queryFn: async () => {
      const nowIso = new Date().toISOString();
      const count = { count: 'exact' as const, head: true };
      const [settings, sessions, liveInvoices, liveMembers, coaches, policies, imported, plansImported, plansWithCard] = await Promise.all([
        supabase.from('app_settings').select('sms_sending_enabled,sms_registration_verified,studio_class_capacity,online_class_capacity,public_schedule_source,pilot_mode').eq('id', 1).maybeSingle(),
        supabase.from('class_schedules').select('id', count).eq('status', 'scheduled').gt('start_time', nowIso),
        supabase.from('invoices').select('id', count).eq('environment', 'live').eq('status', 'paid'),
        supabase.from('memberships').select('id', count).eq('environment', 'live').in('status', ['active', 'past_due']),
        supabase.from('user_roles').select('id', count).eq('role', 'coach'),
        supabase.from('studio_policies').select('id', count),
        supabase.from('member_imports').select('id', count).eq('environment', 'live'),
        supabase.from('member_imports').select('id', count).eq('environment', 'live').not('plan_key', 'is', null),
        supabase.from('member_imports').select('id', count).eq('environment', 'live').not('plan_key', 'is', null).not('billing_started_at', 'is', null),
      ]);
      const failed = [settings, sessions, liveInvoices, liveMembers, coaches, policies, imported, plansImported, plansWithCard].find(result => result.error);
      if (failed?.error) throw failed.error;
      return {
        settings: settings.data, sessions: sessions.count ?? 0, liveInvoices: liveInvoices.count ?? 0, liveMembers: liveMembers.count ?? 0, coaches: coaches.count ?? 0,
        policies: policies.count ?? 0, imported: imported.count ?? 0, plansImported: plansImported.count ?? 0, plansWithCard: plansWithCard.count ?? 0,
      };
    },
  });
  const data = query.data;
  const checks: { label: string; ready: boolean; optional?: boolean }[] = data ? [
    { label: 'Class sizes confirmed (12 in studio / 10 on Zoom)', ready: (data.settings?.studio_class_capacity ?? 0) > 0 && (data.settings?.online_class_capacity ?? 0) > 0 },
    { label: `Upcoming classes loaded in the new schedule (${data.sessions} open)`, ready: data.sessions > 0 },
    { label: `Instructor accounts set up (${data.coaches})`, ready: data.coaches > 0 },
    { label: 'Studio policies published', ready: data.policies > 0 },
    { label: `Live payments taken (${data.liveInvoices} paid)`, ready: data.liveInvoices > 0 },
    { label: `PunchPass members imported (${data.imported})`, ready: data.imported > 0 },
    { label: `Carried-over memberships with a card on file (${data.plansWithCard} of ${data.plansImported})`, ready: data.plansImported > 0 && data.plansWithCard === data.plansImported },
    { label: `Members on live memberships (${data.liveMembers})`, ready: data.liveMembers > 0 },
    { label: 'Online booking and purchases open to every member (pilot mode off)', ready: data.settings?.pilot_mode === false },
    { label: 'Public schedule switched to the new booking system', ready: data.settings?.public_schedule_source === 'native' },
    { label: 'Text messages registered and switched on', ready: Boolean(data.settings?.sms_registration_verified && data.settings?.sms_sending_enabled), optional: true },
  ] : [];
  const required = checks.filter(check => !check.optional);
  return (
    <ReportState query={query}>
      <section className="space-y-3">
        <div>
          <h2 className="font-hero text-lg uppercase">PunchPass cutover readiness</h2>
          <p className="text-sm text-muted-foreground">{required.filter(check => check.ready).length} of {required.length} ready. PunchPass stays the public schedule until every line is ready and you switch it in Schedule. Only then turn off renewals in PunchPass.</p>
        </div>
        <ul className="divide-y rounded-xl border bg-card">
          {checks.map(check => (
            <li key={check.label} className="flex items-center justify-between gap-3 p-4 text-sm">
              <span className="flex items-center gap-2">{check.ready ? <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" /> : <AlertCircle className="h-4 w-4 shrink-0 text-muted-foreground" />}{check.label}</span>
              <Badge variant={check.ready ? 'default' : 'secondary'}>{check.ready ? 'Ready' : check.optional ? 'Optional' : 'Pending'}</Badge>
            </li>
          ))}
        </ul>
      </section>
    </ReportState>
  );
}
