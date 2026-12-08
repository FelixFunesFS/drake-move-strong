import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, CalendarCheck2, DollarSign, Minus, UserCheck, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { centsToUsd } from '@/lib/reportingMetrics';
import { ReportState, useAdminReport, type ReportScope } from './shared';

export function ChartPanel({ title, description, action, children }: { title: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border bg-card text-foreground shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <h3 className="font-hero text-lg uppercase">{title}</h3>
          {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      <div className="min-w-0 p-3 sm:p-5">{children}</div>
    </section>
  );
}

export function EmptyChart({ children = 'Nothing in this period yet.' }: { children?: ReactNode }) {
  return <p className="flex min-h-48 items-center justify-center rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export function ReportData({ children }: { children: ReactNode }) {
  return (
    <details className="group rounded-xl border bg-card text-foreground shadow-card">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 p-4 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        Detailed data & spreadsheet exports
        <span aria-hidden className="text-xl text-muted-foreground transition-transform group-open:rotate-45">+</span>
      </summary>
      <div className="space-y-8 border-t p-4 sm:p-5">{children}</div>
    </details>
  );
}

export function DeltaBadge({ value, suffix = ' pts' }: { value: number; suffix?: string }) {
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${value > 0 ? 'text-link' : value < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {value > 0 ? '+' : ''}{value}{suffix} vs prior period
    </span>
  );
}

export function ReportDrilldown({ open, onOpenChange, title, description, children }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string; children: ReactNode }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full max-w-full flex-col gap-0 p-0 text-foreground sm:max-w-md">
        <SheetHeader className="border-b p-6 pr-12 text-left">
          <SheetTitle className="font-hero text-2xl uppercase">{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-6">{children}</div>
      </SheetContent>
    </Sheet>
  );
}

interface Executive {
  recurring_now_cents: number;
  collected_cents: number;
  previous_collected_cents: number;
  active_members: number;
  past_due: number;
  on_hold: number;
  member_net: number;
  intro_rate: number;
  previous_intro_rate: number;
  intro_delta: number;
  intro_paid: number;
  intro_total: number;
  target_pct: number;
  fill_rate: number;
  previous_fill_rate: number;
  fill_delta: number;
  booked: number;
  capacity: number;
}

export function ExecutiveSummary({ scope }: { scope: ReportScope }) {
  const query = useAdminReport<Executive>('executive', scope);
  const data = query.data;
  return (
    <section aria-labelledby="executive-pulse" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="executive-pulse" className="font-hero text-xl uppercase">Studio pulse</h2>
          <p className="text-sm text-muted-foreground">The four numbers to check first. Select one to explore the full report.</p>
        </div>
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Comparisons use the previous matching period</span>
      </div>
      <ReportState query={query}>
        {data && <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <PulseCard to="/admin/reports?tab=revenue" icon={DollarSign} label="Recurring / 4 weeks" value={centsToUsd(data.recurring_now_cents)}>
            <span>{centsToUsd(data.collected_cents)} collected this period</span>
          </PulseCard>
          <PulseCard to="/admin/reports?tab=memberships" icon={Users} label="Active members" value={data.active_members}>
            <span className={data.member_net > 0 ? 'text-link' : data.member_net < 0 ? 'text-destructive' : ''}>{data.member_net > 0 ? '+' : ''}{data.member_net} net this period · {data.on_hold} on hold</span>
          </PulseCard>
          <PulseCard to="/admin/reports?tab=funnel" icon={UserCheck} label="Intro to paid" value={`${data.intro_rate}%`}>
            <span>{data.intro_paid} of {data.intro_total} intros · target {data.target_pct}%</span>
            <DeltaBadge value={data.intro_delta} />
          </PulseCard>
          <PulseCard to="/admin/reports?tab=attendance" icon={CalendarCheck2} label="Class fill rate" value={`${data.fill_rate}%`}>
            <span>{data.booked} bookings for {data.capacity} spots</span>
            <DeltaBadge value={data.fill_delta} />
          </PulseCard>
        </div>}
      </ReportState>
    </section>
  );
}

function PulseCard({ to, icon: Icon, label, value, children }: { to: string; icon: typeof DollarSign; label: string; value: ReactNode; children: ReactNode }) {
  return (
    <Link to={to} className="group relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-xl border bg-card p-4 text-foreground shadow-card transition-colors hover:border-primary/40 hover:bg-highlight/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
      <span className="flex items-start justify-between gap-2">
        <span className="app-kicker !tracking-[0.08em]">{label}</span>
        <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />
      </span>
      <span className="font-hero text-3xl leading-none tabular-nums sm:text-4xl">{value}</span>
      <span className="flex flex-col items-start gap-1 text-xs leading-relaxed text-muted-foreground">{children}</span>
    </Link>
  );
}
