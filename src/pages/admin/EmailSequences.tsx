import { useState, useCallback } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Copy, Check, Mail, Clock, Heart, UserCheck,
  TrendingUp, AlertCircle, Sparkles, ArrowRight,
  Monitor, Smartphone, Moon, Send, Eye
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getEmailPreviewHtml } from '@/lib/emailTemplates';
import { NURTURE_EMAILS } from '../../../supabase/functions/_shared/nurtureEmails';

interface EmailStep {
  day: number;
  dayLabel: string;
  stepName: string;
  subject: string;
  goal: string;
  psychology: string;
  keyElements: string[];
  type: 'relationship' | 'conversion' | 'personal';
  fromLine: string;
  previewText: string;
}

function sequenceSteps(sequence: 'new-lead' | 'win-back'): EmailStep[] {
  return NURTURE_EMAILS.filter(email => email.sequence === sequence).map((email, index) => ({
    day: Number(email.dayLabel.replace('Day ', '')) || 0, dayLabel: email.dayLabel,
    stepName: `${index + 1}. ${email.heading}`, subject: email.subject,
    goal: email.cta ? email.cta.label : 'Invite a reply',
    psychology: 'One clear purpose, a short message and a direct next step.',
    keyElements: [email.preheader, email.photo ? 'Authentic studio photograph' : 'Text-led personal message', email.cta ? 'One primary action' : 'Reply directly to the studio'],
    type: email.cta ? 'relationship' : 'personal', fromLine: 'David Drake — Drake Fitness', previewText: email.preheader,
  }));
}
const newLeadSequence = sequenceSteps('new-lead');
const winBackSequence = sequenceSteps('win-back');

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={handleCopy}>
      {copied ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5 text-muted-foreground" />}
    </Button>
  );
}

function EmailCard({ step, index, total, sequenceKey, onPreview }: { step: EmailStep; index: number; total: number; sequenceKey: 'new-lead' | 'win-back'; onPreview: (seq: 'new-lead' | 'win-back', dayLabel: string, subject: string) => void }) {
  const typeConfig = {
    relationship: { label: 'Relationship', badgeClass: 'bg-primary/10 text-primary border-primary/20', icon: Heart, dotClass: 'bg-primary' },
    conversion: { label: 'Conversion', badgeClass: 'bg-accent/20 text-accent-foreground border-accent/30', icon: TrendingUp, dotClass: 'bg-accent' },
    personal: { label: 'Personal Touch', badgeClass: 'bg-muted text-foreground border-border', icon: UserCheck, dotClass: 'bg-muted-foreground' },
  };
  const config = typeConfig[step.type];
  const Icon = config.icon;

  return (
    <div className="relative flex gap-4 md:gap-6">
      <div className="hidden md:flex flex-col items-center">
        <div className={cn('w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-primary-foreground font-bold text-sm', config.dotClass)}>
          {step.day === 0 ? '⚡' : step.day}
        </div>
        {index < total - 1 && <div className="w-0.5 flex-1 bg-border mt-2" />}
      </div>
      <Card className="min-w-0 flex-1 p-4 md:p-6 mb-4 md:mb-6 border shadow-sm hover:shadow-md transition-shadow">
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span className="text-sm font-bold text-foreground">{step.stepName}</span>
          <span className="text-xs text-muted-foreground">· {step.dayLabel}</span>
          <Badge variant="outline" className={cn('text-xs ml-auto', config.badgeClass)}>
            <Icon className="h-3 w-3 mr-1" />{config.label}
          </Badge>
        </div>
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xs text-muted-foreground">From: {step.fromLine}</span>
        </div>
        <div className="flex items-start gap-2 mb-2">
          <Mail className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
          <h3 className="font-semibold text-foreground text-sm md:text-base leading-snug flex-1">{step.subject}</h3>
          <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => onPreview(sequenceKey, step.dayLabel, step.subject)} title="Preview email">
            <Eye className="h-3.5 w-3.5 text-muted-foreground" />
          </Button>
          <CopyButton text={step.subject} />
        </div>
        <p className="text-xs text-muted-foreground italic ml-6 mb-3">{step.previewText}</p>
        <div className="flex items-center gap-2 mb-3 ml-6">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-focal-strong" />
          <span className="text-sm font-medium text-foreground">{step.goal}</span>
        </div>
        <div className="bg-muted/60 rounded-lg p-3 mb-3 ml-6">
          <p className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Why it works:</strong> {step.psychology}
          </p>
        </div>
        <ul className="space-y-1.5 ml-6">
          {step.keyElements.map((el, i) => (
            <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
              <ArrowRight className="h-3 w-3 mt-0.5 shrink-0 text-primary" />
              <span>{el}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function SequenceTimeline({ steps, sequenceKey, onPreview }: { steps: EmailStep[]; sequenceKey: 'new-lead' | 'win-back'; onPreview: (seq: 'new-lead' | 'win-back', dayLabel: string, subject: string) => void }) {
  return (
    <Accordion type="single" collapsible className="mx-auto max-w-3xl">
      {steps.map((step, i) => <AccordionItem key={step.day} value={`step-${i}`}><AccordionTrigger className="gap-3 text-left"><span className="shrink-0 text-xs text-muted-foreground">{step.dayLabel}</span><span className="min-w-0 flex-1 font-medium">{step.stepName}</span></AccordionTrigger><AccordionContent><EmailCard step={step} index={i} total={steps.length} sequenceKey={sequenceKey} onPreview={onPreview} /></AccordionContent></AccordionItem>)}
    </Accordion>
  );
}

function ProviderTips() {
  const tips = [
    { icon: Monitor, title: 'Gmail', tips: ['Keep emails under 102KB to avoid clipping', 'Use inline styles — Gmail strips <style> tags', 'Test with both light and dark mode'] },
    { icon: Smartphone, title: 'Outlook', tips: ['Images blocked by default — use ALT text', 'Avoid CSS floats — use tables for layout', 'Test Windows Outlook + Outlook.com separately'] },
    { icon: Moon, title: 'Apple Mail / Dark Mode', tips: ['Add dark mode meta tag for color inversion', 'Use transparent PNGs for logos', 'Test both iOS Mail and macOS Mail'] },
  ];
  return (
    <div className="mt-8">
      <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
        <AlertCircle className="h-5 w-5 text-focal-strong" />
        Email Provider Compatibility
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {tips.map((provider) => (
          <Card key={provider.title} className="p-4 border">
            <div className="flex items-center gap-2 mb-3">
              <provider.icon className="h-5 w-5 text-primary" />
              <h4 className="font-semibold text-sm text-foreground">{provider.title}</h4>
            </div>
            <ul className="space-y-2">
              {provider.tips.map((tip, i) => (
                <li key={i} className="text-xs text-muted-foreground flex items-start gap-2">
                  <span className="text-primary mt-0.5">•</span>{tip}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}

function EmailPreviewDialog({ open, onOpenChange, sequenceKey, dayLabel, subject }: { open: boolean; onOpenChange: (o: boolean) => void; sequenceKey: 'new-lead' | 'win-back'; dayLabel: string; subject: string }) {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [htmlCopied, setHtmlCopied] = useState(false);
  const html = getEmailPreviewHtml(sequenceKey, dayLabel);
  const attachPreview = useCallback((iframe: HTMLIFrameElement | null) => {
    if (!iframe || !html) return;
    const doc = iframe.contentDocument;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
    }
  }, [html]);

  const handleCopyHtml = () => {
    if (!html) return;
    navigator.clipboard.writeText(html);
    setHtmlCopied(true);
    toast.success('Raw HTML copied — paste directly into PunchPass');
    setTimeout(() => setHtmlCopied(false), 2500);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl w-[95vw] h-[85vh] flex flex-col p-0 gap-0">
        <DialogHeader className="px-4 py-3 border-b flex-shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <DialogTitle className="min-w-0 flex-1 text-sm font-semibold">{subject}</DialogTitle>
            <div className="flex items-center gap-1 shrink-0">
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={handleCopyHtml}
                disabled={!html}
              >
                {htmlCopied ? <Check className="h-3.5 w-3.5 mr-1 text-primary" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                {htmlCopied ? 'Copied!' : 'Copy HTML'}
              </Button>
              <Button
                variant={device === 'desktop' ? 'default' : 'ghost'}
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => setDevice('desktop')}
              >
                <Monitor className="h-3.5 w-3.5 mr-1" />Desktop
              </Button>
              <Button
                variant={device === 'mobile' ? 'default' : 'ghost'}
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => setDevice('mobile')}
              >
                <Smartphone className="h-3.5 w-3.5 mr-1" />Mobile
              </Button>
            </div>
          </div>
        </DialogHeader>
        <div className="flex-1 overflow-auto bg-muted/30 flex justify-center p-4">
          {html ? (
            <iframe
              ref={attachPreview}
              title="Email Preview"
              className="border rounded-lg bg-background shadow-sm transition-all duration-300"
              style={{
                width: device === 'desktop' ? 600 : 375,
                maxWidth: '100%',
                height: '100%',
                minHeight: 500,
              }}
            />
          ) : (
            <div className="flex items-center justify-center text-muted-foreground text-sm">
              No preview available for this email.
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function EmailSequences() {
  const [sending, setSending] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [preview, setPreview] = useState<{ open: boolean; seq: 'new-lead' | 'win-back'; dayLabel: string; subject: string }>({ open: false, seq: 'new-lead', dayLabel: '', subject: '' });

  const handlePushToResend = async () => {
    const ok = window.confirm(
      'Push 37 cleaned win-back contacts + 4 broadcast drafts to Resend?\n\nThis will create or update the "Drake Fitness — Winback 2026" audience and generate 4 draft broadcasts (Day 0, 4, 7, 12). You\'ll review and schedule send times in the Resend dashboard.'
    );
    if (!ok) return;
    setPushing(true);
    try {
      const dayLabels = ['Day 0', 'Day 4', 'Day 7', 'Day 12'];
      const templates: Record<string, string> = {};
      for (const d of dayLabels) {
        const html = getEmailPreviewHtml('win-back', d);
        if (html) templates[d] = html;
      }
      const { data, error } = await supabase.functions.invoke('push-winback-to-resend', {
        body: { templates },
      });
      if (error) throw error;
      const added = data?.contacts?.added ?? 0;
      const skipped = data?.contacts?.skipped ?? 0;
      const okBroadcasts = (data?.broadcasts ?? []).filter((b: { broadcast_id?: string }) => b.broadcast_id).length;
      toast.success(`Audience updated: +${added} added, ${skipped} skipped. ${okBroadcasts}/4 broadcast drafts created. Review & schedule in Resend.`);
      console.log('push-winback-to-resend result:', data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to push to Resend';
      toast.error(msg);
      console.error(err);
    } finally {
      setPushing(false);
    }
  };

  const handleSendPreviews = async () => {
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('send-nurture-previews');
      if (error) throw error;
      toast.success(`${data.sent} of ${data.total} preview emails sent!`);
      if (data.failed > 0) toast.warning(`${data.failed} emails failed to send.`);
    } catch (err) {
      toast.error('Failed to send preview emails. DNS may still be verifying.');
      console.error(err);
    } finally {
      setSending(false);
    }
  };

  const handleSendWinbackPreview = async () => {
    const to = window.prompt('Send 4 win-back previews to:', 'envision@mkqconsulting.com');
    if (!to || !to.includes('@')) return;
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('send-nurture-previews', {
        body: { to, sequence: 'win-back' },
      });
      if (error) throw error;
      toast.success(`${data.sent} win-back previews sent to ${to}`);
      if (data.failed > 0) toast.warning(`${data.failed} emails failed to send.`);
    } catch (err) {
      toast.error('Failed to send win-back previews.');
      console.error(err);
    } finally {
      setSending(false);
    }
  };

  const handlePreview = (seq: 'new-lead' | 'win-back', dayLabel: string, subject: string) => {
    setPreview({ open: true, seq, dayLabel, subject });
  };

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div>
            <h1 className="text-2xl md:text-3xl font-hero font-bold text-foreground uppercase tracking-tight">Email Nurture Playbook</h1>
            <p className="text-muted-foreground mt-1 text-sm md:text-base">Proven sequences for converting leads and re-engaging lapsed members.</p>
          </div>
          <div className="flex flex-col flex-wrap gap-2 sm:flex-row">
            <Button loading={pushing} loadingText="Pushing…"
              variant="outline"
              onClick={handlePushToResend}
              disabled={pushing}
              title="Push 37 cleaned contacts + 4 broadcast drafts to Resend"
            >
              <Send className="h-4 w-4 mr-2" />
              {'Push Winback to Resend'}
            </Button>
            <Button loading={sending} loadingText="Sending…" variant="outline" onClick={handleSendWinbackPreview} disabled={sending} title="Send the 4 win-back drafts to a single address">
              <Heart className="h-4 w-4 mr-2" />
              Send Win-Back Preview
            </Button>
            <Button loading={sending} loadingText="Sending…" variant="gold" onClick={handleSendPreviews} disabled={sending}>
              <Send className="h-4 w-4 mr-2" />
              {'Send Preview Emails'}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'New Lead Emails', value: '8', sub: '30-day sequence' },
            { label: 'Win-Back Emails', value: '5', sub: '35-day sequence' },
            { label: 'Conversion Emails', value: '3', sub: 'Across both tracks' },
            { label: 'Personal Touches', value: '3', sub: 'Plain-text style' },
          ].map((stat) => (
            <Card key={stat.label} className="p-3 md:p-4 border text-center">
              <div className="text-xl md:text-2xl font-bold text-primary">{stat.value}</div>
              <div className="text-xs font-medium text-foreground">{stat.label}</div>
              <div className="text-xs text-muted-foreground">{stat.sub}</div>
            </Card>
          ))}
        </div>

        <Tabs defaultValue="new-lead" className="w-full">
          <TabsList className="w-full grid grid-cols-2 h-auto">
            <TabsTrigger value="new-lead" className="text-xs md:text-sm py-2.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Clock className="h-4 w-4 mr-1.5 hidden sm:inline" />New Lead Nurture
            </TabsTrigger>
            <TabsTrigger value="win-back" className="text-xs md:text-sm py-2.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Heart className="h-4 w-4 mr-1.5 hidden sm:inline" />Win-Back Sequence
            </TabsTrigger>
          </TabsList>
          <TabsContent value="new-lead" className="mt-6">
            <Card className="p-4 md:p-5 border border-primary/20 bg-primary/5 mb-6">
              <h3 className="font-semibold text-foreground text-sm mb-2">Strategy: Try 2 Free Classes → Member</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-muted-foreground">
                <div><strong className="text-foreground">Days 0–1:</strong> Reduce remorse + remove friction</div>
                <div><strong className="text-foreground">Days 5–18:</strong> Build trust + social proof + check-in</div>
                <div><strong className="text-foreground">Days 24–30:</strong> Convert only after value is proven</div>
              </div>
            </Card>
            <SequenceTimeline steps={newLeadSequence} sequenceKey="new-lead" onPreview={handlePreview} />
          </TabsContent>
          <TabsContent value="win-back" className="mt-6">
            <Card className="p-4 md:p-5 border border-primary/20 bg-primary/5 mb-6">
              <h3 className="font-semibold text-foreground text-sm mb-2">Strategy: Lapsed Member → Return Visit</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-muted-foreground">
                <div><strong className="text-foreground">Days 0–5:</strong> Warm re-engagement, no pitch</div>
                <div><strong className="text-foreground">Days 12–21:</strong> Social proof + low-barrier offer</div>
                <div><strong className="text-foreground">Day 35:</strong> Soft close — plant the seed</div>
              </div>
            </Card>
            <SequenceTimeline steps={winBackSequence} sequenceKey="win-back" onPreview={handlePreview} />
          </TabsContent>
        </Tabs>

        <Accordion type="single" collapsible><AccordionItem value="providers"><AccordionTrigger>Email compatibility</AccordionTrigger><AccordionContent><ProviderTips /></AccordionContent></AccordionItem></Accordion>
      </div>

      <EmailPreviewDialog
        open={preview.open}
        onOpenChange={(o) => setPreview((p) => ({ ...p, open: o }))}
        sequenceKey={preview.seq}
        dayLabel={preview.dayLabel}
        subject={preview.subject}
      />
    </>
  );
}
