import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Loader2, Pencil, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { billingRequest } from '@/lib/billingClient';

type Template = Tables<'message_templates'>;
const CATEGORY: Record<string, { label: string; hint: string }> = {
  essential: { label: 'Essential', hint: 'Always sent: bookings, class changes, billing.' },
  reminder: { label: 'Reminders', hint: 'Members can switch these off.' },
  marketing: { label: 'Tips & offers', hint: 'Unsubscribe link, daytime only, daily limit.' },
};
const VARIABLES = '{{first_name}} {{class_name}} {{class_day}} {{class_time}} {{instructor}} {{class_location}} {{plan_name}} {{price}} {{renewal_date}} {{amount_due}} {{amount_paid}} {{credits}} {{expires_on}} {{milestone}}';

function EmailPreview({ html }: { html: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    doc.open(); doc.write(html); doc.close();
  }, [html]);
  return <iframe ref={frame} title="Email preview" sandbox="allow-same-origin" className="h-[520px] w-full rounded-lg border bg-white" />;
}

export default function TemplatesPanel() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<Template | null>(null);
  const [preview, setPreview] = useState<{ subject: string; html: string; sms: string | null } | null>(null);
  const set = (patch: Partial<Template>) => setDraft(current => current && ({ ...current, ...patch }));
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ['message-templates'] }); void queryClient.invalidateQueries({ queryKey: ['message-sequences'] }); };

  const templates = useQuery({
    queryKey: ['message-templates'],
    queryFn: async () => { const { data, error } = await supabase.from('message_templates').select('*').order('name'); if (error) throw error; return data ?? []; },
  });
  const payload = (template: Template) => ({ template_key: template.key, draft: { subject: template.subject, heading: template.heading, body: template.body, cta_label: template.cta_label || null, cta_path: template.cta_path || null, sms_body: template.sms_body || null } });
  const render = useMutation({
    mutationFn: (template: Template) => billingRequest<{ subject: string; html: string; sms: string | null }>('process-messaging-outbox', { action: 'preview', ...payload(template) }),
    onSuccess: setPreview, onError: (error: Error) => toast.error(error.message),
  });
  const sendTest = useMutation({
    mutationFn: (template: Template) => billingRequest<{ to: string }>('process-messaging-outbox', { action: 'test', ...payload(template) }),
    onSuccess: result => toast.success(`Test sent to ${result.to}`), onError: (error: Error) => toast.error(error.message),
  });
  const save = useMutation({
    mutationFn: async (template: Template) => {
      const { error } = await supabase.from('message_templates').update({ subject: template.subject.trim(), heading: template.heading.trim(), body: template.body.trim(), cta_label: template.cta_label?.trim() || null, cta_path: template.cta_path?.trim() || null, sms_body: template.sms_body?.trim() || null }).eq('key', template.key);
      if (error) throw error;
    },
    onSuccess: () => { toast.success('Email saved'); setDraft(null); setPreview(null); refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });
  const toggle = useMutation({
    mutationFn: async (template: Template) => { const { error } = await supabase.from('message_templates').update({ is_active: !template.is_active }).eq('key', template.key); if (error) throw error; },
    onSuccess: refresh, onError: (error: Error) => toast.error(error.message),
  });

  const groups = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const shown = (templates.data ?? []).filter(item => !needle || `${item.name} ${item.subject}`.toLowerCase().includes(needle));
    return Object.keys(CATEGORY).map(key => ({ key, items: shown.filter(item => item.category === key) })).filter(group => group.items.length);
  }, [templates.data, search]);

  if (templates.isLoading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading emails" /></div>;
  if (templates.isError) return <p role="alert" className="text-destructive">{(templates.error as Error).message}</p>;
  return (
    <div className="space-y-6">
      <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search emails" aria-label="Search emails" className="max-w-sm" />
      {groups.length === 0 && <p className="text-muted-foreground">No emails match “{search}”.</p>}
      {groups.map(group => (
        <section key={group.key} className="space-y-2">
          <div><h3 className="font-hero text-lg uppercase">{CATEGORY[group.key].label}</h3><p className="text-sm text-muted-foreground">{CATEGORY[group.key].hint}</p></div>
          <ul className="divide-y rounded-lg border bg-card">
            {group.items.map(item => (
              <li key={item.key} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{item.name} {item.sms_body && <Badge variant="outline" className="ml-1">+ text</Badge>}</div>
                  <p className="truncate text-sm text-muted-foreground">{item.subject}</p>
                </div>
                <label className="flex items-center gap-2 text-sm"><Switch checked={item.is_active} disabled={toggle.isPending} onCheckedChange={() => toggle.mutate(item)} />{item.is_active ? 'On' : 'Off'}</label>
                <Button size="sm" variant="outline" onClick={() => { setDraft(item); setPreview(null); }}><Pencil className="h-4 w-4" />Edit</Button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <Dialog open={Boolean(draft)} onOpenChange={open => { if (!open) { setDraft(null); setPreview(null); } }}>
        <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
          <DialogHeader><DialogTitle>{draft?.name}</DialogTitle><DialogDescription>{draft && CATEGORY[draft.category]?.hint} Use placeholders such as {'{{first_name}}'}; they are filled in for each member.</DialogDescription></DialogHeader>
          {draft && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <div className="space-y-1.5"><Label htmlFor="tpl-subject">Subject line</Label><Input id="tpl-subject" value={draft.subject} maxLength={200} onChange={event => set({ subject: event.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="tpl-heading">Heading</Label><Input id="tpl-heading" value={draft.heading} maxLength={120} onChange={event => set({ heading: event.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="tpl-body">Message (blank line between paragraphs)</Label><Textarea id="tpl-body" value={draft.body} rows={11} maxLength={4000} onChange={event => set({ body: event.target.value })} /></div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label htmlFor="tpl-cta">Button label</Label><Input id="tpl-cta" value={draft.cta_label ?? ''} maxLength={60} onChange={event => set({ cta_label: event.target.value })} /></div>
                  <div className="space-y-1.5"><Label htmlFor="tpl-path">Button opens</Label><Input id="tpl-path" value={draft.cta_path ?? ''} maxLength={200} onChange={event => set({ cta_path: event.target.value })} placeholder="/member/bookings" /></div>
                </div>
                {draft.category !== 'marketing' && <div className="space-y-1.5"><Label htmlFor="tpl-sms">Text message (leave empty for email only)</Label><Textarea id="tpl-sms" value={draft.sms_body ?? ''} rows={3} maxLength={300} onChange={event => set({ sms_body: event.target.value })} /></div>}
                <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">Placeholders: {VARIABLES}</p>
              </div>
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" disabled={render.isPending} onClick={() => render.mutate(draft)}><Eye className="h-4 w-4" />{render.isPending ? 'Rendering…' : 'Preview'}</Button>
                  <Button variant="outline" disabled={sendTest.isPending} onClick={() => sendTest.mutate(draft)}><Send className="h-4 w-4" />{sendTest.isPending ? 'Sending…' : 'Send test to me'}</Button>
                </div>
                {preview ? (
                  <>
                    <p className="text-sm"><span className="text-muted-foreground">Subject:</span> {preview.subject}</p>
                    <EmailPreview html={preview.html} />
                    {preview.sms && <p className="rounded-md border p-3 text-sm"><span className="text-muted-foreground">Text:</span> {preview.sms}</p>}
                  </>
                ) : <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Press Preview to see this email with sample member details.</p>}
              </div>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => { setDraft(null); setPreview(null); }}>Close</Button><Button disabled={save.isPending} onClick={() => draft && save.mutate(draft)}>{save.isPending ? 'Saving…' : 'Save email'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
