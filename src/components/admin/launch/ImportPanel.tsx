import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Download, FileUp, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { supabase } from '@/integrations/supabase/client';
import { combineTransferPacks } from '@/lib/returnCampaign';
import { parseCsv } from '@/lib/csv';
import { IMPORT_FIELDS, MAX_IMPORT_ROWS, PLAN_CHOICE_LABEL, buildImportRows, guessColumns, guessPlan, type ImportField, type ImportRow, type PlanChoice } from '@/lib/memberImport';
import { downloadCsv } from '@/lib/reportingMetrics';
import { addDaysToKey, formatStudio, studioDateKey } from '@/lib/studioTime';

const NONE = 'none';
const PREVIEW_LIMIT = 100;
interface ImportResult { imported: number; updated: number; skipped: { email: string; reason: string }[] }
const day = (key: string | null) => key ? formatStudio(`${key}T17:00:00Z`, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const carries = (row: ImportRow) => row.plan_key === 'drake_longevity_four_week' ? 'Unlimited membership'
  : row.plan_key ? `Foundation membership · ${row.credits} class${row.credits === 1 ? '' : 'es'} left` : `${row.credits} class${row.credits === 1 ? '' : 'es'}`;

/** Upload a PunchPass export, match its columns, decide which pass continues on which plan, review, then import. Nothing is emailed here. */
export function ImportPanel({ environment }: { environment: 'sandbox' | 'live' }) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<{ name: string; headers: string[]; rows: string[][] } | null>(null);
  const [columns, setColumns] = useState<Partial<Record<ImportField, number>>>({});
  const [planMap, setPlanMap] = useState<Record<string, PlanChoice>>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const today = studioDateKey(new Date());

  async function read(selected: File | undefined) {
    setFailure(''); setResult(null); setFile(null);
    if (!selected) return;
    if (selected.size > 2_000_000) { setFailure('That file is larger than 2 MB. Export only your active members, or split the file in two.'); return; }
    const table = parseCsv(await selected.text());
    if (table.length < 2) { setFailure('That file has no member rows. Export your customers from PunchPass as a CSV file and try again.'); return; }
    if (table.length - 1 > MAX_IMPORT_ROWS) { setFailure(`That file has ${table.length - 1} rows. Import up to ${MAX_IMPORT_ROWS} at a time.`); return; }
    setFile({ name: selected.name, headers: table[0], rows: table.slice(1) });
    setColumns(guessColumns(table[0]));
    setPlanMap({});
  }

  const passes = useMemo(() => {
    if (!file || columns.pass == null) return [];
    const counts = new Map<string, number>();
    for (const row of file.rows) { const name = (row[columns.pass] ?? '').trim(); counts.set(name, (counts.get(name) ?? 0) + 1); }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [file, columns.pass]);
  const rows = useMemo(() => file ? combineTransferPacks(buildImportRows(file.rows, columns, pass => planMap[pass] ?? guessPlan(pass), today)) : [], [file, columns, planMap, today]);
  const ready = rows.filter(row => !row.problem);
  const problems = rows.filter(row => row.problem);

  async function submit() {
    setBusy(true); setFailure('');
    const { data, error } = await supabase.rpc('admin_import_members', { _environment: environment, _rows: ready.map(({ line: _line, problem: _problem, ...row }) => row) });
    setBusy(false);
    if (error) { setFailure(error.message); return; }
    const outcome = data as unknown as ImportResult;
    setResult(outcome); setFile(null);
    toast.success(`${outcome.imported + outcome.updated} member${outcome.imported + outcome.updated === 1 ? '' : 's'} imported`);
    await queryClient.invalidateQueries({ queryKey: ['member-imports'] });
    await queryClient.invalidateQueries({ queryKey: ['admin-cutover-readiness'] });
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-6">
        <h2 className="font-hero text-lg uppercase">1. Upload your PunchPass export</h2>
        <p className="text-sm text-muted-foreground">In PunchPass, export your active customers with their pass, classes remaining and next billing date as a CSV file. Nothing is emailed and nobody is charged by importing: you review first, then send invites from the Imported members tab.</p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5"><Label htmlFor="import-file">CSV file</Label><Input id="import-file" type="file" accept=".csv,text/csv" onChange={event => { void read(event.target.files?.[0]); event.target.value = ''; }} /></div>
          <Button type="button" variant="outline" onClick={() => downloadCsv('drake-fitness-import-example.csv',
            ['First Name', 'Last Name', 'Email', 'Phone', 'Pass Name', 'Classes Remaining', 'Next Billing Date', 'Pass Expiration'],
            [['Pat', 'Smith', 'pat@example.com', '843-555-0101', 'Gold Membership', 5, addDaysToKey(today, 14), ''], ['Sam', 'Lee', 'sam@example.com', '', 'VIP Unlimited', '', addDaysToKey(today, 21), ''], ['Lee', 'Jones', 'lee@example.com', '', '10 Class Pass', 4, '', addDaysToKey(today, 90)]])}>
            <Download className="h-4 w-4" />Example file
          </Button>
        </div>
        {file && <p className="flex items-center gap-2 text-sm"><FileUp className="h-4 w-4 text-primary" />{file.name}: {file.rows.length} row{file.rows.length === 1 ? '' : 's'}</p>}
        {failure && <p role="alert" className="rounded-lg border border-destructive p-3 text-sm text-destructive">{failure}</p>}
        {environment === 'sandbox' && <p className="rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground">Test mode: this import is only visible with test payments and never affects real members.</p>}
      </section>

      {result && (
        <section role="status" className="space-y-3 rounded-xl border bg-card p-4 sm:p-6">
          <h2 className="flex items-center gap-2 font-hero text-lg uppercase"><CheckCircle2 className="h-5 w-5 text-primary" />Import finished</h2>
          <p className="text-sm">{result.imported} added, {result.updated} updated, {result.skipped.length} left out. Next: open the Imported members tab to send activation invites.</p>
          {result.skipped.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{result.skipped.map(item => <li key={item.email}>{item.email || '(no email)'}: {item.reason}</li>)}</ul>}
        </section>
      )}

      {file && (
        <>
          <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
            <div><h2 className="font-hero text-lg uppercase">2. Match the columns</h2><p className="text-sm text-muted-foreground">We matched what we could from the headings. Correct anything that is wrong.</p></div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {IMPORT_FIELDS.map(({ field, label, hint }) => (
                <div key={field} className="space-y-1.5">
                  <Label htmlFor={`column-${field}`}>{label}</Label>
                  <Select value={columns[field] == null ? NONE : String(columns[field])} onValueChange={value => setColumns(current => ({ ...current, [field]: value === NONE ? undefined : Number(value) }))}>
                    <SelectTrigger id={`column-${field}`}><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value={NONE}>Not in this file</SelectItem>{file.headers.map((header, index) => <SelectItem key={index} value={String(index)}>{header || `Column ${index + 1}`}</SelectItem>)}</SelectContent>
                  </Select>
                  {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
                </div>
              ))}
            </div>
          </section>

          {passes.length > 0 && (
            <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
              <div><h2 className="font-hero text-lg uppercase">3. Which plan does each pass continue on?</h2><p className="text-sm text-muted-foreground">Memberships keep their PunchPass renewal date, so nobody is charged twice. Class packs carry over only the classes that are left.</p></div>
              <ul className="space-y-3">
                {passes.map(([name, count]) => (
                  <li key={name} className="grid gap-2 sm:grid-cols-[1fr_20rem] sm:items-center">
                    <Label htmlFor={`pass-${name}`} className="font-normal">{name || '(no pass name)'} <span className="text-muted-foreground">· {count} member{count === 1 ? '' : 's'}</span></Label>
                    <Select value={planMap[name] ?? guessPlan(name)} onValueChange={value => setPlanMap(current => ({ ...current, [name]: value as PlanChoice }))}>
                      <SelectTrigger id={`pass-${name}`}><SelectValue /></SelectTrigger>
                      <SelectContent>{(Object.keys(PLAN_CHOICE_LABEL) as PlanChoice[]).map(choice => <SelectItem key={choice} value={choice}>{PLAN_CHOICE_LABEL[choice]}</SelectItem>)}</SelectContent>
                    </Select>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><h2 className="font-hero text-lg uppercase">{passes.length > 0 ? '4' : '3'}. Review and import</h2><p className="text-sm text-muted-foreground"><strong className="text-foreground">{ready.length} ready</strong> · {problems.length} will be left out</p></div>
              <div className="flex flex-wrap gap-2">
                {problems.length > 0 && <Button variant="outline" size="sm" onClick={() => downloadCsv('drake-fitness-import-left-out.csv', ['Line', 'Email', 'Name', 'Pass', 'Why it is left out'], problems.map(row => [row.line, row.email, `${row.first_name} ${row.last_name}`.trim(), row.source_pass, row.problem]))}><Download className="h-4 w-4" />Left-out rows</Button>}
                <Button disabled={busy || ready.length === 0} onClick={submit}>{busy ? 'Importing…' : `Import ${ready.length} member${ready.length === 1 ? '' : 's'}`}</Button>
              </div>
            </div>
            <div className="overflow-x-auto rounded-xl border bg-card">
              <Table>
                <TableHeader><TableRow><TableHead>Line</TableHead><TableHead>Member</TableHead><TableHead>Carries over</TableHead><TableHead>First charge / expiry</TableHead><TableHead>Result</TableHead></TableRow></TableHeader>
                <TableBody>
                  {[...problems, ...ready].slice(0, PREVIEW_LIMIT).map(row => (
                    <TableRow key={row.line}>
                      <TableCell className="tabular-nums text-muted-foreground">{row.line}</TableCell>
                      <TableCell><span className="block font-medium">{`${row.first_name} ${row.last_name}`.trim() || '—'}</span><span className="block text-muted-foreground">{row.email || '(no email)'}</span></TableCell>
                      <TableCell>{row.problem ? <span className="text-muted-foreground">{row.source_pass || '—'}</span> : carries(row)}</TableCell>
                      <TableCell>{row.problem ? '—' : row.plan_key ? `First charge ${day(row.next_billing_date)}` : row.credits_expire_on ? `Good through ${day(row.credits_expire_on)}` : 'Good for 6 months'}</TableCell>
                      <TableCell>{row.problem ? <span className="flex items-start gap-1.5 text-destructive"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />{row.problem}</span> : <Badge>Ready</Badge>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {rows.length > PREVIEW_LIMIT && <p className="text-sm text-muted-foreground">Showing the first {PREVIEW_LIMIT} of {rows.length} rows, problems first. All {ready.length} ready rows will be imported.</p>}
          </section>
        </>
      )}
    </div>
  );
}
