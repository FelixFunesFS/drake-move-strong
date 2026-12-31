import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { OwnerChecklistPanel } from '@/components/admin/status/OwnerChecklistPanel';
import { ReportState } from '@/components/admin/reports/shared';
import { SEO } from '@/components/SEO';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { STATUS_AREAS, STATUS_LABEL, statusCounts, type FeatureStatus } from '@/data/systemStatus';
import { supabase } from '@/integrations/supabase/client';

const TONE: Record<FeatureStatus, 'default' | 'secondary' | 'outline'> = { ready: 'default', held: 'secondary', person: 'outline' };
const delay = (hours: number) => hours === 0 ? 'Right away' : hours % 24 === 0 ? `Day ${hours / 24}` : `After ${hours} hours`;
const CATEGORY: Record<string, string> = { essential: 'Service messages', reminder: 'Reminders', marketing: 'Marketing' };

function StatusBadge({ status, who }: { status: FeatureStatus; who?: string }) {
  return <Badge variant={TONE[status]} className="shrink-0 whitespace-nowrap">{status === 'person' && who ? `Needs ${who}` : STATUS_LABEL[status]}</Badge>;
}

/** One page that answers: what works, what is held until launch, what is waiting on a person, and which campaigns exist. */
export default function Status() {
  const counts = statusCounts();
  const waiting = STATUS_AREAS.flatMap(area => area.features.filter(f => f.next).map(f => ({ ...f, area: area.name })));
  const live = useQuery({
    queryKey: ['admin-status-live'],
    queryFn: async () => {
      const [settings, sequences, steps, templates] = await Promise.all([
        supabase.from('app_settings').select('member_communications_locked,public_schedule_source,pilot_mode').eq('id', 1).maybeSingle(),
        supabase.from('message_sequences').select('id,name,is_active,trigger_label,stop_condition,description').order('created_at'),
        supabase.from('sequence_steps').select('sequence_id,step_order,delay_hours,template_key').order('step_order'),
        supabase.from('message_templates').select('key,name,category,sms_body').order('name'),
      ]);
      const failed = [settings, sequences, steps, templates].find(r => r.error);
      if (failed?.error) throw failed.error;
      return { settings: settings.data, sequences: sequences.data ?? [], steps: steps.data ?? [], templates: templates.data ?? [] };
    },
  });
  const data = live.data;
  const texts = data?.templates.filter(t => t.sms_body) ?? [];
  const templateName = (key: string) => data?.templates.find(t => t.key === key);

  return <>
    <SEO title="Status & To-Do" description="What is built, what is waiting on a person and which campaigns exist." noindex />
    <div className="space-y-10">
      <div>
        <h1 className="font-hero text-3xl uppercase md:text-4xl">Status &amp; To-Do</h1>
        <p className="mt-1 max-w-2xl text-muted-foreground">Where everything stands. Short version first; open any line for the detail.</p>
      </div>

      <section aria-label="Summary" className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3">
        {(['ready', 'held', 'person'] as FeatureStatus[]).map(status => <div key={status} className="bg-card p-4 text-foreground sm:p-5">
          <p className="app-kicker">{STATUS_LABEL[status]}</p>
          <p className="mt-1 font-hero text-4xl leading-none">{counts[status]}</p>
          <p className="mt-2 text-sm text-muted-foreground">{status === 'ready' ? 'Built and in use today.' : status === 'held' ? 'Built, and deliberately switched off.' : 'Built, waiting on someone to act.'}</p>
        </div>)}
      </section>

      <section className="space-y-3">
        <div><h2 className="font-hero text-xl uppercase">David’s checklist</h2><p className="text-sm text-muted-foreground">His private, saved list with links and steps. He needs no sign-in.</p></div>
        <OwnerChecklistPanel />
      </section>

      <section className="space-y-3">
        <div><h2 className="font-hero text-xl uppercase">Waiting on a person</h2><p className="text-sm text-muted-foreground">Nothing here needs more building. Each line needs a decision, an account or a switch.</p></div>
        <ul className="divide-y rounded-xl border bg-card text-foreground">{waiting.map(f => <li key={f.name} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0"><p className="font-medium">{f.name}</p><p className="text-sm text-muted-foreground">{f.next}</p></div>
          <StatusBadge status={f.status} who={f.who} />
        </li>)}</ul>
      </section>

      <section className="space-y-3">
        <div><h2 className="font-hero text-xl uppercase">What’s built</h2><p className="text-sm text-muted-foreground">{STATUS_AREAS.length} areas. Open one to see each feature and its fine print.</p></div>
        <Accordion type="multiple" className="rounded-xl border bg-card px-4 text-foreground sm:px-5">
          {STATUS_AREAS.map(area => {
            const c = statusCounts([area]);
            return <AccordionItem key={area.name} value={area.name} className="last:border-b-0">
              <AccordionTrigger className="gap-3 text-left hover:no-underline">
                <span className="min-w-0 flex-1"><span className="block font-heading text-base font-semibold">{area.name}</span><span className="block text-sm font-normal text-muted-foreground">{area.summary}</span>
                  <span className="mt-1 block text-xs font-normal text-muted-foreground">{[c.ready && `${c.ready} working`, c.held && `${c.held} off until launch`, c.person && `${c.person} need a person`].filter(Boolean).join(' · ')}</span></span>
              </AccordionTrigger>
              <AccordionContent>
                <ul className="divide-y border-t">{area.features.map(f => <li key={f.name} className="py-3">
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3"><p className="font-medium">{f.name}</p><StatusBadge status={f.status} who={f.who} /></div>
                  <p className="mt-1 text-sm">{f.summary}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{f.detail}</p>
                  {f.next && <p className="mt-1 text-sm"><span className="font-medium">Next:</span> {f.next}</p>}
                </li>)}</ul>
              </AccordionContent>
            </AccordionItem>;
          })}
        </Accordion>
      </section>

      <section className="space-y-3">
        <div><h2 className="font-hero text-xl uppercase">Campaigns</h2><p className="text-sm text-muted-foreground">Read live from what is saved in <Link to="/admin/messaging" className="underline underline-offset-4">Messaging</Link>, where the wording and timing are edited.</p></div>
        <ReportState query={live}>
          {data && <>
            <p className="rounded-xl border bg-card p-4 text-sm text-foreground">
              <span className="font-medium">{data.settings?.member_communications_locked ? 'Member messages are on hold.' : 'Member messages are being sent.'}</span>{' '}
              {data.settings?.member_communications_locked ? 'Nobody receives them, staff and test accounts included, until the hold is released. You can still send yourself a test from Messaging.' : 'The pre-launch hold has been released.'}{' '}
              {data.templates.length} messages are saved, {texts.length} of them with a text; {data.sequences.filter(s => s.is_active).length} of {data.sequences.length} sequences are switched on. The class schedule follows {data.settings?.public_schedule_source === 'native' ? 'the new booking system' : 'PunchPass'}.
            </p>
            <Accordion type="multiple" className="rounded-xl border bg-card px-4 text-foreground sm:px-5">
              {data.sequences.map(seq => {
                const steps = data.steps.filter(s => s.sequence_id === seq.id);
                return <AccordionItem key={seq.id} value={seq.id} className="last:border-b-0">
                  <AccordionTrigger className="gap-3 text-left hover:no-underline">
                    <span className="min-w-0 flex-1"><span className="block font-medium">{seq.name}</span><span className="block text-sm font-normal text-muted-foreground">{steps.length} message{steps.length === 1 ? '' : 's'}{seq.trigger_label ? ` · ${seq.trigger_label}` : ''}</span></span>
                    <Badge variant={seq.is_active ? 'default' : 'secondary'} className="shrink-0">{seq.is_active ? 'On' : 'Paused'}</Badge>
                  </AccordionTrigger>
                  <AccordionContent>
                    {seq.description && <p className="text-sm text-muted-foreground">{seq.description}</p>}
                    <ol className="mt-2 divide-y border-y">{steps.map(step => { const t = templateName(step.template_key); return <li key={step.step_order} className="flex flex-col gap-0.5 py-2 text-sm sm:flex-row sm:justify-between sm:gap-3"><span><span className="font-medium">{delay(step.delay_hours)}:</span> {t?.name ?? step.template_key}</span><span className="text-muted-foreground">{t?.sms_body ? 'Email + text' : 'Email'}</span></li>; })}</ol>
                    {seq.stop_condition && <p className="mt-2 text-sm text-muted-foreground"><span className="font-medium text-foreground">Stops when:</span> {seq.stop_condition}</p>}
                  </AccordionContent>
                </AccordionItem>;
              })}
              <AccordionItem value="texts" className="last:border-b-0">
                <AccordionTrigger className="gap-3 text-left hover:no-underline"><span className="min-w-0 flex-1"><span className="block font-medium">Text messages</span><span className="block text-sm font-normal text-muted-foreground">{texts.length} saved, with their exact wording</span></span></AccordionTrigger>
                <AccordionContent><ul className="divide-y border-y">{texts.map(t => <li key={t.key} className="py-2 text-sm"><p className="font-medium">{t.name}</p><p className="break-words text-muted-foreground">{t.sms_body}</p></li>)}</ul></AccordionContent>
              </AccordionItem>
              {Object.entries(CATEGORY).map(([category, label]) => {
                const list = data.templates.filter(t => t.category === category);
                return <AccordionItem key={category} value={category} className="last:border-b-0">
                  <AccordionTrigger className="gap-3 text-left hover:no-underline"><span className="min-w-0 flex-1"><span className="block font-medium">{label}</span><span className="block text-sm font-normal text-muted-foreground">{list.length} saved messages</span></span></AccordionTrigger>
                  <AccordionContent><ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">{list.map(t => <li key={t.key}>{t.name}</li>)}</ul></AccordionContent>
                </AccordionItem>;
              })}
            </Accordion>
          </>}
        </ReportState>
      </section>
    </div>
  </>;
}
