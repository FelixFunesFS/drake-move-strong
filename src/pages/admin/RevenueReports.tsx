import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail } from 'lucide-react';
import { toast } from 'sonner';
import { AttendancePanel, FunnelPanel, PayrollPanel } from '@/components/admin/reports/ActivityPanels';
import { MembershipsPanel, RetentionPanel, RevenuePanel } from '@/components/admin/reports/FinancePanels';
import type { ReportScope } from '@/components/admin/reports/shared';
import { ExecutiveSummary } from '@/components/admin/reports/Visuals';
import PunchPassPulse from '@/components/admin/reports/PunchPassPulse';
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
  { value: 'attendance', label: 'Attendance' }, { value: 'retention', label: 'Retention' }, { value: 'payroll', label: 'Payroll' },
];
const usesDates = (tab: string) => !['memberships', 'retention'].includes(tab);

function defaultEnvironment(): 'sandbox' | 'live' {
  try { return getStripeEnvironment(); } catch { return 'live'; }
}

export default function Reports() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const snapshotSource = params.get('source') !== 'app';
  const tab = TABS.find(item => item.value === params.get('tab'))?.value ?? 'revenue';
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
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0"><h1 className="font-hero text-3xl uppercase md:text-4xl">Studio Pulse</h1><p className="mt-1 text-muted-foreground">{snapshotSource ? 'Attendance, current clients and class performance.' : 'App payment, membership and booking activity.'}</p></div>
          <details className="w-full sm:w-64">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Report settings</summary>
            <div className="space-y-2 pt-2"><Label>Data source</Label><Select value={snapshotSource ? 'punchpass' : 'app'} onValueChange={value => setParams(previous => { const next = new URLSearchParams(previous); next.set('source', value); return next; })}><SelectTrigger aria-label="Report data source"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="punchpass">PunchPass CSV snapshot</SelectItem><SelectItem value="app">App activity (test / live)</SelectItem></SelectContent></Select></div>
          </details>
        </div>
        {snapshotSource ? <PunchPassPulse /> : <>
        <p role="status" className="text-sm text-muted-foreground">These reports contain app activity only, not PunchPass memberships, payments or attendance. Choose PunchPass CSV snapshot for the pre-cutover studio baseline.</p>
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
              : 'This report always shows the full history to today.'}</p>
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
            <Button loading={sending} loadingText="Sending…" variant="outline" size="sm" className="w-full" disabled={sending} onClick={sendPreview}><Mail className="h-4 w-4" />{'Email me a preview'}</Button>
          </div>
        </div>
        {digest.data?.owner_digest_email && <p className="-mt-3 text-sm text-muted-foreground">The Monday summary goes to {digest.data.owner_digest_email} once live payments have started.</p>}

        <ExecutiveSummary scope={scope} />

        <Tabs value={tab} onValueChange={value => setParams(previous => { const next = new URLSearchParams(previous); next.set('tab', value); return next; })}>
          <div className="sm:hidden">
            <Label htmlFor="report-section" className="mb-1.5">Report</Label>
            <Select value={tab} onValueChange={value => setParams(previous => { const next = new URLSearchParams(previous); next.set('tab', value); return next; })}>
              <SelectTrigger id="report-section" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{TABS.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <TabsList className="hidden h-auto sm:inline-flex">{TABS.map(item => <TabsTrigger key={item.value} value={item.value} className="min-h-11">{item.label}</TabsTrigger>)}</TabsList>
          <TabsContent value="revenue" className="mt-6"><RevenuePanel scope={scope} /></TabsContent>
          <TabsContent value="memberships" className="mt-6"><MembershipsPanel scope={scope} /></TabsContent>
          <TabsContent value="funnel" className="mt-6"><FunnelPanel scope={scope} /></TabsContent>
          <TabsContent value="attendance" className="mt-6"><AttendancePanel scope={scope} /></TabsContent>
          <TabsContent value="retention" className="mt-6"><RetentionPanel scope={scope} /></TabsContent>
          <TabsContent value="payroll" className="mt-6"><PayrollPanel scope={scope} /></TabsContent>
        </Tabs>
        </>}
      </div>
    </>
  );
}
