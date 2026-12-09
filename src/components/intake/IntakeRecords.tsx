import { useState } from 'react';
import { useAuth } from '@/contexts/LazyAuthContext';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { INTAKE_SCHEMA, detailKey, isFieldVisible, type IntakeAnswers } from './schema';
import { intakeHighlights } from '../../../supabase/functions/_shared/intakeValidation';
import { FileText, Download, Loader2, Link as LinkIcon } from 'lucide-react';
import { toast } from 'sonner';

const submittedDate = (date: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', dateStyle: 'medium' }).format(new Date(date));
export function useIntakeIndex() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['training-intake-index', user?.id], enabled: Boolean(user), staleTime: 0, gcTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('client_intakes').select('id,user_id,name,email,created_at,identity_verified,studio_email_sent,client_email_sent').eq('pdf_ready', true).order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}
export type IntakeIndex = NonNullable<ReturnType<typeof useIntakeIndex>['data']>;
export function IntakeButton({ memberId, name, records, unavailable = false, size = 'default' }: { memberId: string; name: string; records: IntakeIndex; unavailable?: boolean; size?: 'default' | 'sm' }) {
  const [open, setOpen] = useState(false);
  const matches = records.filter(record => record.user_id === memberId);
  return <>
    <Button variant="outline" size={size} onClick={() => setOpen(true)}><FileText className="h-4 w-4" />{unavailable ? 'Intake unavailable' : matches.length ? 'Intake on file' : 'Intake'}</Button>
    <IntakeDrawer open={open} onOpenChange={setOpen} name={name} records={matches} unavailable={unavailable} />
  </>;
}
export function IntakeList({ records, query, unavailable = false }: { records: IntakeIndex; query: string; unavailable?: boolean }) {
  const [visible, setVisible] = useState(12);
  const [selected, setSelected] = useState<IntakeIndex[number] | null>(null);
  const filtered = records.filter(record => `${record.name} ${record.email}`.toLowerCase().includes(query.toLowerCase().trim()));
  if (unavailable) return <p role="alert" className="text-destructive">Intakes could not be loaded. Refresh to retry.</p>;
  return <div className="space-y-3">
    {filtered.length === 0 && <p className="py-8 text-center text-muted-foreground">{query ? 'No matching intakes.' : 'No intakes submitted yet.'}</p>}
    {filtered.slice(0, visible).map(record => <div key={record.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b py-4">
      <div className="min-w-0 flex-1"><p className="font-medium break-words">{record.name}</p><p className="text-sm text-muted-foreground break-all">{record.email}</p><div className="mt-2 flex flex-wrap items-center gap-2"><span className="text-xs text-muted-foreground">{submittedDate(record.created_at)}</span><Badge variant="outline">{record.user_id ? 'Linked to member' : 'No account yet'}</Badge></div></div>
      <Button variant="outline" onClick={() => setSelected(record)}><FileText className="h-4 w-4" />View intake</Button>
    </div>)}
    {visible < filtered.length && <Button variant="outline" className="w-full" onClick={() => setVisible(count => count + 12)}>Show more</Button>}
    <IntakeDrawer open={Boolean(selected)} onOpenChange={open => { if (!open) setSelected(null); }} name={selected?.name || 'Intake'} records={selected ? records.filter(record => selected.user_id ? record.user_id === selected.user_id : record.id === selected.id) : []} initialId={selected?.id} />
  </div>;
}
function IntakeDrawer({ open, onOpenChange, name, records, initialId, unavailable }: { open: boolean; onOpenChange: (open: boolean) => void; name: string; records: IntakeIndex; initialId?: string; unavailable?: boolean }) {
  const { user } = useAuth();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const id = records.some(record => record.id === selectedId) ? selectedId : initialId || records[0]?.id;
  const details = useQuery({
    queryKey: ['training-intake', user?.id, id], enabled: open && Boolean(id), staleTime: 0, gcTime: 0,
    queryFn: async () => {
      if (!id) throw new Error('No intake selected.');
      const { data, error } = await supabase.from('client_intakes').select('answers,pdf_path,created_at,identity_verified,studio_email_sent,client_email_sent').eq('id', id).single();
      if (error) throw new Error('This intake could not be opened. Access may have changed.');
      return data;
    },
  });
  const answers = (details.data?.answers || {}) as IntakeAnswers;
  const highlights = intakeHighlights(answers);
  const download = async () => {
    if (!details.data) return;
    setDownloading(true);
    try {
      const { data, error } = await supabase.storage.from('client-intakes').download(details.data.pdf_path);
      if (error) throw error;
      const url = URL.createObjectURL(data); const link = document.createElement('a'); link.href = url; link.download = 'drake-fitness-signed-intake.pdf'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { toast.error('The private PDF could not be downloaded. Please retry.'); }
    finally { setDownloading(false); }
  };
  return <Sheet open={open} onOpenChange={onOpenChange}><SheetContent className="w-full sm:max-w-xl overflow-y-auto bg-card text-foreground">
    <SheetHeader className="pr-7 text-left"><SheetTitle>Intake &amp; health</SheetTitle><SheetDescription className="break-words">{name}</SheetDescription></SheetHeader>
    <div className="mt-6 space-y-5">
      {unavailable ? <p role="alert" className="text-destructive">Intakes could not be loaded. Refresh to retry.</p> : !records.length ? <><p className="text-muted-foreground">No intake on file. Personal and small-group training clients can complete the training intake before their first session.</p><Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText('https://www.drake.fitness/intake'); toast.success('Intake link copied'); } catch { toast.error('Could not copy the link. The form is at www.drake.fitness/intake.'); } }}><LinkIcon className="h-4 w-4" />Copy intake link</Button></> : <>
        {records.length > 1 && <div className="flex flex-wrap gap-2" aria-label="Submission history">{records.map(record => <Button key={record.id} size="sm" variant={record.id === id ? 'secondary' : 'outline'} aria-pressed={record.id === id} onClick={() => setSelectedId(record.id)}>{submittedDate(record.created_at)}</Button>)}</div>}
        {details.isLoading ? <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading intake" /> : details.error ? <div role="alert"><p className="text-destructive">{details.error.message}</p><Button variant="outline" className="mt-3" onClick={() => void details.refetch()}>Retry</Button></div> : details.data && <>
          <div className="space-y-2"><p className="text-sm text-muted-foreground">Submitted {submittedDate(details.data.created_at)}</p><p className="text-xs text-muted-foreground">{details.data.identity_verified ? 'Submitted while signed in to the matching account.' : 'Public submission. Confirm these details with the client.'}</p></div>
          <Button variant="outline" onClick={download} disabled={downloading}>{downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}Signed intake PDF</Button>
          <section className="space-y-3"><h3 className="font-heading font-semibold">Training considerations</h3><p className="text-xs text-muted-foreground">Client-reported history, not a medical assessment.</p>{highlights.length ? <ul className="space-y-3">{highlights.map(item => <li key={item.label} className="border-l-2 border-tide pl-3"><p className="text-sm font-medium">{item.label}</p>{item.detail && <p className="text-sm text-muted-foreground break-words">{item.detail}</p>}</li>)}</ul> : <p className="text-sm text-muted-foreground">No highlighted conditions reported. Review the full history below.</p>}</section>
          <dl className="border-y py-3 text-sm space-y-2"><div><dt className="text-muted-foreground">Emergency contact</dt><dd className="break-words">{String(answers.emergName || 'Not provided')} · {String(answers.emergPhone || '')}</dd></div><div><dt className="text-muted-foreground">Primary goal</dt><dd className="break-words">{String(answers.goal1 || 'Not provided')}</dd></div></dl>
          <Accordion type="single" collapsible>{INTAKE_SCHEMA.filter(step => step.name !== 'Agreement').map(step => <AccordionItem key={step.name} value={step.name}><AccordionTrigger>{step.title || step.name}</AccordionTrigger><AccordionContent><dl className="space-y-4">{step.fields.filter(field => isFieldVisible(field, answers)).flatMap(field => field.items || [field]).map(field => <div key={field.k}><dt className="text-xs text-muted-foreground">{field.q}</dt><dd className="mt-1 break-words whitespace-pre-wrap">{Array.isArray(answers[field.k]) ? (answers[field.k] as string[]).join(', ') || 'None reported' : String(answers[field.k] || 'Not provided')}{answers[detailKey(field.k)] && <p className="mt-1 text-muted-foreground">{String(answers[detailKey(field.k)])}</p>}</dd></div>)}</dl></AccordionContent></AccordionItem>)}</Accordion>
          <p className="text-xs text-muted-foreground">Studio email: {details.data.studio_email_sent ? 'sent' : 'pending'} · Client copy: {details.data.client_email_sent ? 'sent' : 'pending'}</p>
        </>}
      </>}
    </div>
  </SheetContent></Sheet>;
}
