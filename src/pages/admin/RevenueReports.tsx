import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail } from 'lucide-react';
import { toast } from 'sonner';
import AdminLayout from '@/components/admin/AdminLayout';
import { AttendancePanel, FunnelPanel, PayrollPanel } from '@/components/admin/reports/ActivityPanels';
import { MembershipsPanel, RetentionPanel, RevenuePanel } from '@/components/admin/reports/FinancePanels';
import { CutoverPanel } from '@/components/admin/reports/CutoverPanel';
import type { ReportScope } from '@/components/admin/reports/shared';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { billingRequest } from '@/lib/billingClient';
import { RANGE_LABEL, reportRange, type RangePreset } from '@/lib/reportingMetrics';
import { getStripeEnvironment } from '@/lib/stripe';
import { addDaysToKey, formatStudio, studioDateKey } from '@/lib/studioTime';

const TABS = [
  { value: 'revenue', label: 'Revenue' }, { value: 'memberships', label: 'Memberships' }, { value: 'funnel', label: 'Intro funnel' },
  { value: 'attendance', label: 'Attendance' }, { value: 'retention', label: 'Retention' }, { value: 'payroll', label: 'Payroll' }, { value: 'cutover', label: 'Cutover' },
];
const usesDates = (tab: string) => !['memberships', 'retention', 'cutover'].includes(tab);

function defaultEnvironment(): 'sandbox' | 'live' {
  try { return getStripeEnvironment(); } catch { return 'live'; }
}

export default function Reports() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(item => item.value === params.get('tab')) ? params.get('tab')! : 'revenue';
  const [preset, setPreset] = useState<RangePreset>('last28');
  const today = studioDateKey(new Date());
  const [custom, setCustom] = useState({ from: addDaysToKey(today, -27), to: today });
  const [environment, setEnvironment] = useState<'sandbox' | 'live'>(defaultEnvironment);
  const [sending, setSending] = useState(false);
  const scope: ReportScope = useMemo(() => ({ environment, ...reportRange(preset, new Date(), custom) }), [environment, preset, custom]);

  const digest = useQuery({
    queryKey: ['ops-digest-setting'],
    queryFn: async () => { const { data, error } = await supabase.from('ops_settings').select('weekly_digest_enabled,owner_digest_email').eq('id', 1).maybeSingle(); if (error) throw error; return data; },
  });
  async function toggleDigest(enabled: boolean) {
    const { error } = await supabase.from('ops_settings').update({ weekly_digest_enabled: enabled }).eq('id', 1);
    if (error) { toast.error(error.message); return; }
    toast.success(enabled ? 'Monday summary switched on' : 'Monday summary switched off');
    await queryClient.invalidateQueries({ queryKey: ['ops-digest-setting'] });
  }
  async function sendPreview() {
    setSending(true);
    try {
      const result = await billingRequest<{ to: string }>('weekly-owner-digest', { preview: true, environment });
      toast.success(`Summary of the last 7 days sent to ${result.to}`);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'The summary could not be sent.'); }
    finally { setSending(false); }
  }

  return (
    <>
      <SEO title="Reports" description="Revenue, memberships, intro funnel, attendance, retention and payroll for Drake Fitness." />
      <AdminLayout>
        <div className="space-y-6">
          <div>
            <h1 className="font-hero text-3xl uppercase md:text-4xl">Reports</h1>
            <p className="mt-1 text-muted-foreground">Every table can be exported as a spreadsheet file. Dates use studio time (Eastern).</p>
          </div>

          <div className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="report-range">Period</Label>
              <Select value={preset} onValueChange={value => setPreset(value as RangePreset)} disabled={!usesDates(tab)}>
                <SelectTrigger id="report-range"><SelectValue /></SelectTrigger>
                <SelectContent>{(Object.keys(RANGE_LABEL) as RangePreset[]).map(key => <SelectItem key={key} value={key}>{RANGE_LABEL[key]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {preset === 'custom' && usesDates(tab) ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="report-from">From</Label><Input id="report-from" type="date" value={custom.from} max={custom.to} onChange={event => setCustom(current => ({ ...current, from: event.target.value }))} /></div>
                <div className="space-y-1.5"><Label htmlFor="report-to">To</Label><Input id="report-to" type="date" value={custom.to} min={custom.from} max={today} onChange={event => setCustom(current => ({ ...current, to: event.target.value }))} /></div>
              </div>
            ) : (
              <p className="self-end pb-2 text-sm text-muted-foreground">{usesDates(tab)
                ? `${formatStudio(scope.from, { month: 'short', day: 'numeric', year: 'numeric' })} – ${formatStudio(new Date(scope.to.getTime() - 1), { month: 'short', day: 'numeric', year: 'numeric' })}`
                : tab === 'cutover' ? 'The checklist always shows the current state.' : 'This report always shows the full history to today.'}</p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="report-environment">Payments</Label>
              <Select value={environment} onValueChange={value => setEnvironment(value as 'sandbox' | 'live')}>
                <SelectTrigger id="report-environment"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="live">Live (real money)</SelectItem><SelectItem value="sandbox">Test mode</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="weekly-digest">Monday summary email</Label>
                <Switch id="weekly-digest" checked={Boolean(digest.data?.weekly_digest_enabled)} disabled={digest.isLoading} onCheckedChange={toggleDigest} />
              </div>
              <Button variant="outline" size="sm" className="w-full" disabled={sending} onClick={sendPreview}><Mail className="h-4 w-4" />{sending ? 'Sending…' : 'Email me a preview'}</Button>
            </div>
          </div>
          {digest.data?.owner_digest_email && <p className="-mt-3 text-sm text-muted-foreground">The Monday summary goes to {digest.data.owner_digest_email} once live payments have started.</p>}

          <Tabs value={tab} onValueChange={value => setParams(previous => { const next = new URLSearchParams(previous); next.set('tab', value); return next; })}>
            <TabsList className="h-auto flex-wrap justify-start">{TABS.map(item => <TabsTrigger key={item.value} value={item.value}>{item.label}</TabsTrigger>)}</TabsList>
            <TabsContent value="revenue" className="mt-6"><RevenuePanel scope={scope} /></TabsContent>
            <TabsContent value="memberships" className="mt-6"><MembershipsPanel scope={scope} /></TabsContent>
            <TabsContent value="funnel" className="mt-6"><FunnelPanel scope={scope} /></TabsContent>
            <TabsContent value="attendance" className="mt-6"><AttendancePanel scope={scope} /></TabsContent>
            <TabsContent value="retention" className="mt-6"><RetentionPanel scope={scope} /></TabsContent>
            <TabsContent value="payroll" className="mt-6"><PayrollPanel scope={scope} /></TabsContent>
            <TabsContent value="cutover" className="mt-6"><CutoverPanel /></TabsContent>
          </Tabs>
        </div>
      </AdminLayout>
    </>
  );
}
