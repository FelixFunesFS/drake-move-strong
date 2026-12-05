import type { ReactNode } from 'react';
import { InfoTip } from '@/components/ui/info-tip';
import { useQuery } from '@tanstack/react-query';
import { Download, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { supabase } from '@/integrations/supabase/client';
import { downloadCsv } from '@/lib/reportingMetrics';

export interface ReportScope { environment: 'sandbox' | 'live'; from: Date; to: Date }
export type ReportKind = 'revenue' | 'memberships' | 'funnel' | 'attendance' | 'retention' | 'payroll' | 'today';

/** Reports are computed in the database for admins only; the browser just displays them. */
export function useAdminReport<T>(kind: ReportKind, scope: ReportScope) {
  return useQuery({
    queryKey: ['admin-report', kind, scope.environment, scope.from.toISOString(), scope.to.toISOString()],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_report', { _kind: kind, _environment: scope.environment, _from: scope.from.toISOString(), _to: scope.to.toISOString() });
      if (error) throw error;
      return data as unknown as T;
    },
  });
}

export function ReportState({ query, children }: { query: { isLoading: boolean; error: unknown; data: unknown }; children: ReactNode }) {
  if (query.isLoading) return <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading report" /></div>;
  if (query.error || !query.data) return <p role="alert" className="rounded-xl border border-destructive p-4 text-destructive">{(query.error as Error)?.message ?? 'This report could not be loaded.'}</p>;
  return <div className="space-y-8">{children}</div>;
}

export function Stat({ label, value, hint, tone, tip }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'good' | 'warn'; tip?: string }) {
  return (
    <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-xl border bg-card p-4 text-foreground before:absolute before:inset-x-0 before:top-0 before:h-[3px] before:bg-tide/70">
      <p className="app-kicker flex items-start justify-between gap-1 !tracking-[0.08em]"><span className="min-w-0">{label}</span>{tip && <InfoTip tip={tip} label={`About ${label}`} className="-my-1 -mr-1" />}</p>
      <div>
        <p className={`mt-1 font-hero text-3xl leading-tight ${tone === 'good' ? 'text-link' : tone === 'warn' ? 'text-destructive' : ''}`}>{value}</p>
        {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}
export const StatGrid = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;

/** `value` is what the table and the spreadsheet show; `render` replaces only the on-screen cell (a link or button, for instance). */
export interface Column<T> { label: string; value: (row: T) => string | number | null | undefined; align?: 'right'; csv?: (row: T) => string | number | null | undefined; render?: (row: T) => ReactNode }

/** Every report table can be downloaded as a spreadsheet file with the same columns. */
export function ReportTable<T>({ title, description, columns, rows, filename, empty }: { title: string; description?: string; columns: Column<T>[]; rows: T[]; filename: string; empty: string }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h3 className="font-hero text-lg uppercase">{title}</h3>{description && <p className="text-sm text-muted-foreground">{description}</p>}</div>
        <Button variant="outline" size="sm" disabled={rows.length === 0} onClick={() => downloadCsv(filename, columns.map(column => column.label), rows.map(row => columns.map(column => (column.csv ?? column.value)(row))))}><Download className="h-4 w-4" />Export CSV</Button>
      </div>
      {rows.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{empty}</p> : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader><TableRow>{columns.map(column => <TableHead key={column.label} className={column.align === 'right' ? 'text-right' : undefined}>{column.label}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{rows.map((row, index) => <TableRow key={index}>{columns.map(column => <TableCell key={column.label} className={column.align === 'right' ? 'text-right tabular-nums' : undefined}>{column.render ? column.render(row) : column.value(row) ?? '—'}</TableCell>)}</TableRow>)}</TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

/** Simple horizontal bars: readable on a phone and by screen readers, no chart library needed. */
export function Bars({ title, items, format }: { title: string; items: { label: string; value: number; hint?: string }[]; format: (value: number) => string }) {
  const max = Math.max(1, ...items.map(item => item.value));
  return (
    <section className="space-y-3">
      <h3 className="font-hero text-lg uppercase">{title}</h3>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">Nothing in this period yet.</p> : (
        <ul className="space-y-2 rounded-xl border bg-card p-4">
          {items.map(item => (
            <li key={item.label} className="grid grid-cols-[minmax(6.5rem,9rem)_1fr_auto] items-center gap-3 text-sm">
              <span className="text-muted-foreground">{item.label}</span>
              <span className="h-3 overflow-hidden rounded-full bg-muted" aria-hidden><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(2, (item.value / max) * 100)}%` }} /></span>
              <span className="font-medium tabular-nums">{format(item.value)}{item.hint ? <span className="ml-2 font-normal text-muted-foreground">{item.hint}</span> : null}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
