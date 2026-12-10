import { useState } from 'react';
import { BookOpen, Check, Download, FileText, Mail, Sparkles } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import coaching from '@/assets/david-coaching-form.jpg';
import studio from '@/assets/studio-full-view.jpg';
import group from '@/assets/group-overhead-press-class.jpg';
import type { EditorialDraft } from '../../../supabase/functions/generate-editorial/policy';

interface Edition { draft: EditorialDraft; slug: string; articleHtml: string; newsletterHtml: string }
export interface EditorialPost { title: string; seo_title: string; slug: string; excerpt: string; content: string; thumbnail_url: string; read_time: number }
const photos = [{ name: 'Coaching detail', filename: 'david-coaching-form.jpg', src: coaching }, { name: 'Studio space', filename: 'studio-full-view.jpg', src: studio }, { name: 'Group training', filename: 'group-overhead-press-class.jpg', src: group }];
export function EditorialGenerator({ open, onOpenChange, onUse }: { open: boolean; onOpenChange: (open: boolean) => void; onUse: (post: EditorialPost) => void }) {
  const [topic, setTopic] = useState('');
  const [notes, setNotes] = useState('');
  const [style, setStyle] = useState<'editorial' | 'personal'>('editorial');
  const [photo, setPhoto] = useState(photos[0]);
  const [edition, setEdition] = useState<Edition | null>(null);
  const [editionPhoto, setEditionPhoto] = useState(photos[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [approved, setApproved] = useState(false);
  async function generate() {
    setBusy(true); setError('');
    try {
      const { data, error: failure } = await supabase.functions.invoke('generate-editorial', { body: { topic, notes, style, photo: photo.filename } });
      if (failure) {
        let message = 'Could not generate this edition. Your topic and notes are preserved.';
        if (failure.context instanceof Response) {
          const body = await failure.context.json().catch(() => null);
          if (typeof body?.error === 'string') message = body.error;
        }
        throw new Error(message);
      }
      if (data?.error || !data?.draft || !data.articleHtml || !data.newsletterHtml) throw new Error(data?.error || 'No usable edition was returned.');
      setEdition(data); setEditionPhoto(photo); setApproved(false);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not generate this edition.'); }
    finally { setBusy(false); }
  }
  function downloadNewsletter() {
    if (!edition) return;
    const url = URL.createObjectURL(new Blob([edition.newsletterHtml], { type: 'text/html' }));
    const link = document.createElement('a'); link.href = url; link.download = `${edition.slug}-newsletter-draft.html`; link.click(); URL.revokeObjectURL(url);
    toast.success('Newsletter draft downloaded — nothing sent');
  }
  function useDraft() {
    if (!edition || !approved) return;
    const words = edition.draft.sections.flatMap(s => s.paragraphs).join(' ').split(/\s+/).length;
    onUse({ title: edition.draft.title, seo_title: edition.draft.seoTitle, slug: edition.slug, excerpt: edition.draft.excerpt, content: edition.articleHtml, thumbnail_url: editionPhoto.filename, read_time: Math.max(1, Math.ceil(words / 220)) });
  }
  return <Dialog open={open} onOpenChange={value => { if (!busy) onOpenChange(value); }}>
    <DialogContent className="max-h-[92dvh] max-w-5xl overflow-y-auto">
      <DialogHeader><DialogTitle className="font-hero text-2xl uppercase">Editorial studio</DialogTitle></DialogHeader>
      <div className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="min-w-0 space-y-5">
          <div className="space-y-2"><Label htmlFor="editorial-topic">Topic or coach insight</Label><Input id="editorial-topic" value={topic} maxLength={500} onChange={e => setTopic(e.target.value)} placeholder="What is this edition about?" disabled={busy} /></div>
          <div className="space-y-2"><Label htmlFor="editorial-notes">Real details & coaching notes</Label><Textarea id="editorial-notes" rows={5} value={notes} maxLength={5000} onChange={e => setNotes(e.target.value)} placeholder="Add your source notes" disabled={busy} /><p className="text-xs text-muted-foreground">Only include facts and stories you have permission to share.</p></div>
          <fieldset className="space-y-2"><legend className="text-sm font-medium">Newsletter composition</legend><div className="grid grid-cols-2 gap-2">{(['editorial','personal'] as const).map(value => <Button key={value} variant={style === value ? 'secondary' : 'outline'} aria-pressed={style === value} disabled={busy} onClick={() => setStyle(value)}><Mail className="h-4 w-4" />{value === 'editorial' ? 'Photo editorial' : 'Coach note'}</Button>)}</div></fieldset>
          <fieldset className="space-y-2"><legend className="text-sm font-medium">Studio photograph</legend><div className="grid grid-cols-3 gap-2">{photos.map(item => <Button key={item.filename} variant={photo.filename === item.filename ? 'secondary' : 'outline'} className="h-auto min-w-0 flex-col gap-2 p-1.5" aria-pressed={photo.filename === item.filename} onClick={() => setPhoto(item)} disabled={busy}><img src={item.src} alt={item.name} className="aspect-[4/3] w-full rounded object-cover" /><span className="whitespace-normal text-xs leading-snug">{item.name}</span></Button>)}</div></fieldset>
          <Button className="w-full" loading={busy} loadingText="Creating your edition…" disabled={busy || topic.trim().length < 8} onClick={generate}><Sparkles className="h-4 w-4" />{edition ? 'Generate a new edition' : 'Create edition'}</Button>
          {busy && <p role="status" className="text-sm text-muted-foreground">Shaping the angle, writing and checking the edition…</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <div className="min-w-0 border-t border-border pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          {!edition ? <div className="space-y-4"><img src={photo.src} alt={photo.name} className="aspect-[16/9] w-full rounded object-cover" /><h3 className="font-heading text-xl">From the studio</h3><Badge variant="outline">New edition</Badge></div> : <Tabs defaultValue="article" className="min-w-0">
            <TabsList className="grid w-full grid-cols-3"><TabsTrigger value="article"><BookOpen className="mr-1 h-4 w-4" />Article</TabsTrigger><TabsTrigger value="newsletter"><Mail className="mr-1 h-4 w-4" />Email</TabsTrigger><TabsTrigger value="review"><Check className="mr-1 h-4 w-4" />Review</TabsTrigger></TabsList>
            <TabsContent value="article" className="space-y-5"><Badge variant="outline">AI-assisted draft · unpublished</Badge><img src={editionPhoto.src} alt={editionPhoto.name} className="aspect-[16/9] w-full rounded object-cover" /><h2 className="break-words font-heading text-2xl">{edition.draft.title}</h2><p className="text-muted-foreground">{edition.draft.excerpt}</p>{edition.draft.sections.map((section, index) => <section key={index} className="space-y-3"><h3 className="font-heading text-lg">{section.heading}</h3>{section.paragraphs.map((p, i) => <p key={i} className="break-words text-sm leading-7">{p}</p>)}</section>)}</TabsContent>
            <TabsContent value="newsletter" className="space-y-3"><p className="font-heading text-sm">Subject: {edition.draft.newsletter.subject}</p><iframe title="Newsletter draft preview" srcDoc={edition.newsletterHtml} sandbox="" className="h-[560px] w-full rounded border border-border bg-card" /><Button variant="outline" onClick={downloadNewsletter}><Download className="h-4 w-4" />Download email draft</Button><p className="text-xs text-muted-foreground">Nothing sends automatically. The article must be live and your mailing provider’s unsubscribe link added before delivery.</p></TabsContent>
            <TabsContent value="review" className="space-y-4"><h3 className="font-heading">Editorial angle</h3><p className="text-sm text-muted-foreground">{edition.draft.angle}</p><h3 className="font-heading">Photography direction</h3><p className="text-sm text-muted-foreground">{edition.draft.photoDirection}</p><h3 className="font-heading">Owner review</h3><ul className="list-disc space-y-2 pl-5 text-sm">{edition.draft.checks.map((check, i) => <li key={i}>{check}</li>)}</ul></TabsContent>
          </Tabs>}
        </div>
      </div>
      {edition && <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between"><Label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={approved} onChange={e => setApproved(e.target.checked)} className="h-5 w-5 accent-primary" />I have reviewed the facts and wording</Label><Button variant="secondary" onClick={useDraft} disabled={!approved || busy}><FileText className="h-4 w-4" />Open in blog editor</Button></div>}
    </DialogContent>
  </Dialog>;
}
