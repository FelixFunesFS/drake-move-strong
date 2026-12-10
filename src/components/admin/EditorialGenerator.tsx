import { useState } from 'react';
import { BookOpen, Check, Download, FileText, ImagePlus, Mail, Sparkles } from 'lucide-react';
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
import { EDITORIAL_ANGLES, EDITORIAL_FEATURES, type EditorialDraft, type EditorialVisual } from '../../../supabase/functions/generate-editorial/policy';

type Angle = typeof EDITORIAL_ANGLES[number];
type Feature = typeof EDITORIAL_FEATURES[number];
type VisualKind = 'kettlebell' | 'nutrition' | 'recovery' | 'custom';
interface EditionRequest { topic: string; notes: string; style: 'editorial' | 'personal'; photo: string; angle: Angle; features: Feature[] }
interface Edition { draft: EditorialDraft; slug: string; articleHtml: string; newsletterHtml: string; visual: EditorialVisual | null; source: EditionRequest }
export interface EditorialPost { title: string; seo_title: string; slug: string; excerpt: string; content: string; thumbnail_url: string; read_time: number }
const photos = [{ name: 'Coaching detail', filename: 'david-coaching-form.jpg', src: coaching }, { name: 'Studio space', filename: 'studio-full-view.jpg', src: studio }, { name: 'Group training', filename: 'group-overhead-press-class.jpg', src: group }];
const angleLabels: Record<Angle, string> = { educational: 'Educational', longevity: 'Longevity & recovery', nutrition: 'Nutrition & fuel', community: 'Challenge & community', seasonal: 'Seasonal reset', mailbag: 'Member Q&A' };
const angleHints: Record<Angle, string> = { educational: 'Break down one useful skill or training idea.', longevity: 'Connect sustainable training, recovery and everyday life.', nutrition: 'Use practical food ideas without diets or promises.', community: 'Build belonging, consistency and participation.', seasonal: 'Meet the moment without inventing a promotion.', mailbag: 'Answer one real reader question with care.' };
const featureLabels: Record<Feature, string> = { fact: 'Did you know?', research: 'Research capsule', infographic: 'Visual explainer', checklist: 'Coaching checklist', mailbag: 'Next-edition question' };
const visualLabels: Record<VisualKind, string> = { kettlebell: 'Kettlebell detail', nutrition: 'Whole-food fuel', recovery: 'Recovery tools', custom: 'Custom still life' };

export function EditorialGenerator({ open, onOpenChange, onUse }: { open: boolean; onOpenChange: (open: boolean) => void; onUse: (post: EditorialPost) => void }) {
  const [topic, setTopic] = useState('');
  const [notes, setNotes] = useState('');
  const [style, setStyle] = useState<'editorial' | 'personal'>('editorial');
  const [angle, setAngle] = useState<Angle>('educational');
  const [features, setFeatures] = useState<Feature[]>([...EDITORIAL_FEATURES]);
  const [photo, setPhoto] = useState(photos[0]);
  const [visualKind, setVisualKind] = useState<VisualKind>('kettlebell');
  const [visualPrompt, setVisualPrompt] = useState('');
  const [edition, setEdition] = useState<Edition | null>(null);
  const [editionPhoto, setEditionPhoto] = useState(photos[0]);
  const [busyAction, setBusyAction] = useState<'draft' | 'image' | null>(null);
  const [error, setError] = useState('');
  const [approved, setApproved] = useState(false);
  const busy = busyAction !== null;

  async function readFailure(failure: unknown) {
    let message = 'Could not generate this edition. Your topic and notes are preserved.';
    if (failure && typeof failure === 'object' && 'context' in failure && failure.context instanceof Response) {
      const body = await failure.context.json().catch(() => null);
      if (typeof body?.error === 'string') message = body.error;
    }
    return message;
  }
  async function generate() {
    setBusyAction('draft'); setError('');
    const source: EditionRequest = { topic, notes, style, photo: photo.filename, angle, features };
    try {
      const { data, error: failure } = await supabase.functions.invoke('generate-editorial', { body: { action: 'draft', ...source } });
      if (failure) throw new Error(await readFailure(failure));
      if (data?.error || !data?.draft || !data.articleHtml || !data.newsletterHtml) throw new Error(data?.error || 'No usable edition was returned.');
      setEdition({ ...data, source }); setEditionPhoto(photo); setApproved(false);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not generate this edition.'); }
    finally { setBusyAction(null); }
  }
  async function generateVisual() {
    if (!edition) return;
    setBusyAction('image'); setError('');
    try {
      const { data, error: failure } = await supabase.functions.invoke('generate-editorial', { body: { action: 'image', ...edition.source, visualKind, visualPrompt, draft: edition.draft } });
      if (failure) throw new Error(await readFailure(failure));
      if (data?.error || !data?.visual?.url || !data.articleHtml || !data.newsletterHtml) throw new Error(data?.error || 'No usable visual was returned.');
      setEdition({ ...data, source: edition.source }); setApproved(false);
      toast.success('Supporting image added to the article and email draft');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not create the supporting image. Your written edition is unchanged.'); }
    finally { setBusyAction(null); }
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
    <DialogContent className="max-h-[92dvh] max-w-6xl overflow-y-auto">
      <DialogHeader><DialogTitle className="font-hero text-2xl uppercase">Editorial studio</DialogTitle><p className="max-w-2xl text-sm leading-6 text-muted-foreground">Build a useful article and a distinct newsletter, then add one realistic supporting visual if the story needs it.</p></DialogHeader>
      <div className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)]">
        <div className="min-w-0 space-y-6">
          <div className="space-y-2"><Label htmlFor="editorial-topic">Topic or coach insight</Label><Input id="editorial-topic" value={topic} maxLength={500} onChange={e => setTopic(e.target.value)} placeholder="What is this edition about?" disabled={busy} /></div>
          <fieldset className="space-y-2"><legend className="text-sm font-medium">Editorial angle</legend><div className="flex flex-wrap gap-2">{EDITORIAL_ANGLES.map(value => <Button type="button" size="sm" key={value} variant={angle === value ? 'secondary' : 'outline'} aria-pressed={angle === value} disabled={busy} onClick={() => setAngle(value)}>{angleLabels[value]}</Button>)}</div><p className="text-xs leading-5 text-muted-foreground">{angleHints[angle]}</p></fieldset>
          <div className="space-y-2"><Label htmlFor="editorial-notes">Real details, source notes & chart data</Label><Textarea id="editorial-notes" rows={5} value={notes} maxLength={5000} onChange={e => setNotes(e.target.value)} placeholder="Add your source notes" disabled={busy} /><p className="text-xs leading-5 text-muted-foreground">Include facts and stories you have permission to share. Numerical charts use only figures supplied here.</p></div>
          <fieldset className="space-y-2"><legend className="text-sm font-medium">Reading experience</legend><div className="flex flex-wrap gap-2">{EDITORIAL_FEATURES.map(value => { const selected = features.includes(value); return <Button type="button" size="sm" key={value} variant={selected ? 'secondary' : 'outline'} aria-pressed={selected} disabled={busy} onClick={() => setFeatures(current => selected ? current.filter(item => item !== value) : [...current, value])}>{selected && <Check className="h-3.5 w-3.5" />}{featureLabels[value]}</Button>; })}</div><p className="text-xs leading-5 text-muted-foreground">Research and facts require a source link. Empty or unverified modules are left out.</p></fieldset>
          <fieldset className="space-y-2"><legend className="text-sm font-medium">Newsletter composition</legend><div className="grid grid-cols-2 gap-2">{(['editorial', 'personal'] as const).map(value => <Button type="button" key={value} variant={style === value ? 'secondary' : 'outline'} aria-pressed={style === value} disabled={busy} onClick={() => setStyle(value)}><Mail className="h-4 w-4" />{value === 'editorial' ? 'Photo editorial' : 'Coach note'}</Button>)}</div></fieldset>
          <fieldset className="space-y-2"><legend className="text-sm font-medium">Lead studio photograph</legend><div className="grid grid-cols-3 gap-2">{photos.map(item => <Button type="button" key={item.filename} variant={photo.filename === item.filename ? 'secondary' : 'outline'} className="h-auto min-w-0 flex-col gap-2 p-1.5" aria-pressed={photo.filename === item.filename} onClick={() => setPhoto(item)} disabled={busy}><img src={item.src} alt={item.name} className="aspect-[4/3] w-full rounded object-cover" /><span className="whitespace-normal text-xs leading-snug">{item.name}</span></Button>)}</div></fieldset>
          <Button className="w-full" loading={busyAction === 'draft'} loadingText="Creating your edition…" disabled={busy || topic.trim().length < 8} onClick={generate}><Sparkles className="h-4 w-4" />{edition ? 'Generate a new edition' : 'Create edition'}</Button>
          {busyAction === 'draft' && <p role="status" className="text-sm text-muted-foreground">Shaping the angle, checking sources and composing the visual modules…</p>}
          <fieldset className="space-y-3 border-t border-border pt-5"><legend className="px-0 text-sm font-medium">Optional supporting image</legend><p className="text-xs leading-5 text-muted-foreground">Create one separate, realistic still life to break up the article and email. No people, fake studio scenes, logos or embedded words.</p><div className="grid grid-cols-2 gap-2">{(['kettlebell', 'nutrition', 'recovery', 'custom'] as const).map(value => <Button type="button" size="sm" key={value} variant={visualKind === value ? 'secondary' : 'outline'} aria-pressed={visualKind === value} disabled={busy} onClick={() => setVisualKind(value)}>{visualLabels[value]}</Button>)}</div>{visualKind === 'custom' && <div className="space-y-2"><Label htmlFor="editorial-visual-prompt">Still-life art direction</Label><Textarea id="editorial-visual-prompt" rows={3} value={visualPrompt} maxLength={1000} onChange={e => setVisualPrompt(e.target.value)} placeholder="Describe objects, materials and natural lighting" disabled={busy} /></div>}<Button type="button" variant="outline" className="w-full" loading={busyAction === 'image'} loadingText="Creating supporting image…" disabled={!edition || busy || (visualKind === 'custom' && visualPrompt.trim().length < 8)} onClick={generateVisual}><ImagePlus className="h-4 w-4" />{edition?.visual ? 'Replace supporting image' : 'Create supporting image'}</Button>{busyAction === 'image' && <p role="status" className="text-sm text-muted-foreground">Creating and saving one landscape image. Your written edition stays visible.</p>}</fieldset>
          {error && <p role="alert" className="text-sm leading-6 text-destructive">{error}</p>}
        </div>
        <div className="min-w-0 border-t border-border pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          {!edition ? <div className="space-y-4"><img src={photo.src} alt={photo.name} className="aspect-[16/9] w-full rounded object-cover" /><h3 className="font-heading text-xl">From the studio</h3><Badge variant="outline">New edition</Badge><p className="text-sm leading-6 text-muted-foreground">Your preview will combine authentic Drake photography with structured facts, practical lists, visual explainers and a reader question—only where each adds value.</p></div> : <Tabs defaultValue="article" className="min-w-0">
            <TabsList className="grid h-auto w-full grid-cols-3"><TabsTrigger value="article"><BookOpen className="mr-1 h-4 w-4" />Article</TabsTrigger><TabsTrigger value="newsletter"><Mail className="mr-1 h-4 w-4" />Email</TabsTrigger><TabsTrigger value="review"><Check className="mr-1 h-4 w-4" />Review</TabsTrigger></TabsList>
            <TabsContent value="article" className="space-y-5"><div className="flex flex-wrap items-center gap-2"><Badge variant="outline">AI-assisted draft · unpublished</Badge>{edition.visual && <Badge variant="secondary">Supporting image added</Badge>}</div><img src={editionPhoto.src} alt={editionPhoto.name} className="aspect-[16/9] w-full rounded object-cover" /><h2 className="break-words font-heading text-2xl">{edition.draft.title}</h2><p className="leading-7 text-muted-foreground">{edition.draft.excerpt}</p><div className="min-w-0 break-words text-sm leading-7 [&_a]:text-primary [&_a]:underline [&_h2]:mb-3 [&_h2]:mt-8 [&_h2]:font-hero [&_h2]:text-xl [&_h2]:uppercase [&_h3]:mb-2 [&_h3]:font-heading [&_h3]:text-base [&_ol]:m-0 [&_ol]:list-none [&_ol]:p-0 [&_p]:mb-4 [&_ul]:m-0 [&_ul]:list-none [&_ul]:p-0 [&_.editorial-bar-track]:mt-2 [&_.editorial-bar-track]:h-2 [&_.editorial-bar-track]:overflow-hidden [&_.editorial-bar-track]:rounded-full [&_.editorial-bar-track]:bg-tide [&_.editorial-bar-track_span]:block [&_.editorial-bar-track_span]:h-full [&_.editorial-bar-track_span]:bg-primary [&_.editorial-bar-value]:mt-1 [&_.editorial-bar-value]:block [&_.editorial-bar-value]:text-xs [&_.editorial-bar-value]:text-muted-foreground [&_.editorial-checklist]:my-7 [&_.editorial-checklist_li]:mb-2 [&_.editorial-checklist_li]:border-l-2 [&_.editorial-checklist_li]:border-primary [&_.editorial-checklist_li]:pl-3 [&_.editorial-fact]:my-7 [&_.editorial-fact]:border-l-4 [&_.editorial-fact]:border-accent [&_.editorial-fact]:pl-5 [&_.editorial-graphic-item]:flex [&_.editorial-graphic-item]:gap-3 [&_.editorial-graphic-item]:border-t [&_.editorial-graphic-item]:border-border [&_.editorial-graphic-item]:py-4 [&_.editorial-graphic-item_p]:mb-1 [&_.editorial-graphic-item_p]:text-muted-foreground [&_.editorial-infographic]:my-8 [&_.editorial-infographic_figcaption]:mb-3 [&_.editorial-infographic_figcaption]:font-heading [&_.editorial-infographic_figcaption]:text-lg [&_.editorial-kicker]:mb-2 [&_.editorial-kicker]:font-heading [&_.editorial-kicker]:text-xs [&_.editorial-kicker]:font-semibold [&_.editorial-kicker]:uppercase [&_.editorial-kicker]:tracking-wider [&_.editorial-kicker]:text-primary [&_.editorial-mailbag]:my-8 [&_.editorial-mailbag]:border-y [&_.editorial-mailbag]:border-border [&_.editorial-mailbag]:py-5 [&_.editorial-research]:my-7 [&_.editorial-research]:rounded-lg [&_.editorial-research]:bg-muted [&_.editorial-research]:p-5 [&_.editorial-source]:text-xs [&_.editorial-source]:text-muted-foreground [&_.editorial-step]:font-hero [&_.editorial-step]:text-xl [&_.editorial-step]:text-primary [&_.editorial-visual]:my-8 [&_.editorial-visual_img]:aspect-[3/2] [&_.editorial-visual_img]:w-full [&_.editorial-visual_img]:rounded-lg [&_.editorial-visual_img]:object-cover [&_.editorial-visual_figcaption]:mt-2 [&_.editorial-visual_figcaption]:text-xs [&_.editorial-visual_figcaption]:text-muted-foreground" dangerouslySetInnerHTML={{ __html: edition.articleHtml }} /></TabsContent>
            <TabsContent value="newsletter" className="space-y-3"><p className="break-words font-heading text-sm">Subject: {edition.draft.newsletter.subject}</p><iframe title="Newsletter draft preview" srcDoc={edition.newsletterHtml} sandbox="" className="h-[560px] w-full rounded border border-border bg-card" /><Button variant="outline" onClick={downloadNewsletter}><Download className="h-4 w-4" />Download email draft</Button><p className="text-xs leading-5 text-muted-foreground">Nothing sends automatically. The article must be live and your mailing provider’s unsubscribe link added before delivery.</p></TabsContent>
            <TabsContent value="review" className="space-y-5"><div><h3 className="font-heading">Editorial angle</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{edition.draft.angle}</p></div><div><h3 className="font-heading">Source review</h3>{edition.draft.research.finding ? <div className="mt-2 space-y-1 text-sm"><p>{edition.draft.research.citation}</p><a href={edition.draft.research.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-primary underline">Open cited source</a><p className="text-xs text-muted-foreground">Verify the paper and wording before publishing; a linked source is not editorial approval.</p></div> : <p className="mt-1 text-sm text-muted-foreground">No research capsule is included.</p>}</div>{edition.draft.infographic.kind === 'bars' && <div><h3 className="font-heading">Chart source</h3><p className="mt-1 text-sm text-muted-foreground">{edition.draft.infographic.source || 'No source supplied; bars are omitted.'}</p></div>}{edition.draft.floorFact.text && <div><h3 className="font-heading">Floor-fact source</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{edition.draft.floorFact.source}</p><a href={edition.draft.floorFact.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-sm text-primary underline">Open fact source</a></div>}<div><h3 className="font-heading">Photography direction</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{edition.draft.photoDirection}</p>{edition.visual && <p className="mt-2 text-xs text-muted-foreground">One generated, non-people supporting still life is included. Review objects and anatomy-free details for realism.</p>}</div><div><h3 className="font-heading">Owner review</h3><ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6">{edition.draft.checks.map((check, i) => <li key={i}>{check}</li>)}</ul></div></TabsContent>
          </Tabs>}
        </div>
      </div>
      {edition && <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between"><Label className="flex items-start gap-2 text-sm leading-6"><input type="checkbox" checked={approved} onChange={e => setApproved(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-primary" />I have reviewed the facts, sources, visuals and wording</Label><Button variant="secondary" onClick={useDraft} disabled={!approved || busy}><FileText className="h-4 w-4" />Open in blog editor</Button></div>}
    </DialogContent>
  </Dialog>;
}
