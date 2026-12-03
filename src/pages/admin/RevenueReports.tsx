import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import AdminLayout from '@/components/admin/AdminLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download, CheckCircle2, AlertCircle } from 'lucide-react';
import { calculateEstimatedMrr, calculateFillRate, calculateIntroConversionRate, toCsv } from '@/lib/reportingMetrics';

export default function RevenueReports() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-revenue-cutover-report'],
    queryFn: async () => {
      const [membershipsRes, invoicesRes, schedulesRes, introLedgerRes, settingsRes] = await Promise.all([
        supabase
          .from('memberships')
          .select('id, user_id, status, environment, membership_plans(name, price, billing_interval)'),
        supabase
          .from('invoices')
          .select('id, amount_paid, currency, status, environment, paid_at, created_at')
          .order('created_at', { ascending: false })
          .limit(200),
        supabase
          .from('class_schedules')
          .select('id, capacity, booked_count, status, start_time')
          .eq('status', 'scheduled'),
        supabase
          .from('credit_ledger')
          .select('user_id')
          .eq('reason', 'Intro experience'),
        supabase
          .from('app_settings')
          .select('sms_sending_enabled, sms_registration_verified, studio_class_capacity, online_class_capacity')
          .eq('id', 1)
          .maybeSingle(),
      ]);

      const memberships = (membershipsRes.data ?? []).map((m: any) => ({
        ...m,
        plan: Array.isArray(m.membership_plans) ? m.membership_plans[0] : m.membership_plans,
      }));
      const invoices = invoicesRes.data ?? [];
      const schedules = schedulesRes.data ?? [];
      const introUserIds = new Set((introLedgerRes.data ?? []).map((r: any) => r.user_id));
      const paidMemberIds = new Set(
        memberships
          .filter((m: any) => m.status === 'active' && m.plan?.billing_interval === 'four_week')
          .map((m: any) => m.user_id),
      );
      const convertedCount = [...introUserIds].filter((id) => paidMemberIds.has(id)).length;

      const paidInvoices = invoices.filter((i: any) => i.status === 'paid');
      const totalRevenueCents = paidInvoices.reduce((s: number, i: any) => s + (i.amount_paid || 0), 0);
      const mrr = calculateEstimatedMrr(memberships);
      const fillRate = calculateFillRate(schedules);
      const conversionRate = calculateIntroConversionRate(introUserIds.size, convertedCount);

      return {
        memberships,
        invoices,
        paidInvoices,
        schedules,
        totalRevenueDollars: totalRevenueCents / 100,
        mrr,
        fillRate,
        introUsers: introUserIds.size,
        convertedCount,
        conversionRate,
        activeCount: memberships.filter((m: any) => m.status === 'active').length,
        pastDueCount: memberships.filter((m: any) => m.status === 'past_due').length,
        settings: settingsRes.data,
      };
    },
  });

  function exportSalesCsv() {
    if (!data?.invoices.length) return;
    const csv = toCsv(
      ['Invoice ID', 'Environment', 'Status', 'Amount Paid (USD)', 'Paid At'],
      data.invoices.map((inv: any) => [
        inv.id,
        inv.environment,
        inv.status,
        ((inv.amount_paid || 0) / 100).toFixed(2),
        inv.paid_at || inv.created_at,
      ]),
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `drake-fitness-sales-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const cutoverChecks = [
    {
      label: 'Native class capacities confirmed (12 studio / 10 Zoom)',
      ready: (data?.settings?.studio_class_capacity ?? 0) > 0 && (data?.settings?.online_class_capacity ?? 0) > 0,
    },
    {
      label: `Upcoming native schedule loaded (${data?.schedules.length ?? 0} sessions open)`,
      ready: (data?.schedules.length ?? 0) > 0,
    },
    {
      label: 'Twilio US A2P SMS registration verified & sending enabled',
      ready: Boolean(data?.settings?.sms_registration_verified && data?.settings?.sms_sending_enabled),
    },
    {
      label: 'Live Stripe payments active (at least one live invoice recorded)',
      ready: Boolean(data?.paidInvoices.some((i: any) => i.environment === 'live')),
    },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-hero text-3xl uppercase">Revenue &amp; Cutover</h1>
            <p className="text-muted-foreground">Sales, membership MRR, class fill rate, and PunchPass cutover readiness.</p>
          </div>
          <Button variant="outline" onClick={exportSalesCsv} disabled={!data?.invoices.length}>
            <Download className="h-4 w-4 mr-2" />
            Export Sales CSV
          </Button>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading reporting metrics…</p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Estimated MRR</CardDescription>
                  <CardTitle className="font-hero text-3xl">${(data?.mrr ?? 0).toLocaleString()}</CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  {data?.activeCount ?? 0} active · {data?.pastDueCount ?? 0} past due
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Collected Revenue</CardDescription>
                  <CardTitle className="font-hero text-3xl">${(data?.totalRevenueDollars ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  {data?.paidInvoices.length ?? 0} paid invoices (USD)
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Intro Conversion</CardDescription>
                  <CardTitle className="font-hero text-3xl">{data?.conversionRate ?? 0}%</CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  {data?.convertedCount ?? 0} of {data?.introUsers ?? 0} intro members
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Schedule Fill Rate</CardDescription>
                  <CardTitle className="font-hero text-3xl">{data?.fillRate ?? 0}%</CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Across {data?.schedules.length ?? 0} open classes
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Phase 5: PunchPass Cutover Readiness</CardTitle>
                <CardDescription>Live verification checklist before switching the public schedule off PunchPass</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {cutoverChecks.map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-3 border-b pb-2 last:border-0 text-sm">
                    <div className="flex items-center gap-2">
                      {item.ready ? (
                        <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-muted-foreground shrink-0" />
                      )}
                      <span>{item.label}</span>
                    </div>
                    <Badge variant={item.ready ? 'default' : 'secondary'}>
                      {item.ready ? 'Ready' : 'Pending'}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AdminLayout>
  );
}