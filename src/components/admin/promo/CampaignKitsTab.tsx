import { useEffect, useRef, useState } from 'react';
import { Archive, Check, Copy, Download, ExternalLink, Image, Pencil, RotateCcw, Save } from 'lucide-react';
import { zipSync, strToU8 } from 'fflate';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { WithTip } from '@/components/ui/info-tip';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { exportNodeToBlob, getExportSize, type ExportSizeId } from '@/lib/graphics/export';
import { PromoCanvas } from './PromoCanvas';
import { postToSlide, packageDesign } from './packageDesign';
import { STUDIO_PHOTOS } from './photos';
import { CAMPAIGN_CHANNELS, campaignLink, campaignText, createMoveKit, createIntroKit, type CampaignKit, type CampaignId, type CampaignCreative } from './campaignKits';
import type { IncomingPost } from './packageDesign';

const SIZES: { id: ExportSizeId; label: string }[] = [
  { id: 'ig-square', label: 'Square' }, { id: 'ig-story', label: 'Story' }, { id: 'email-wide', label: 'Email banner' },
];
const DRAFT_KEY = 'drake-public-campaign-kits-v1';

function initialKits(): CampaignKit[] {
  const defaults = [createMoveKit(), createIntroKit()];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
    if (!Array.isArray(saved)) return defaults;
    return defaults.map(kit => {
      const match = saved.find(item => item?.id === kit.id);
      if (!match || !Array.isArray(match.creatives)) return kit;
      // Only public copy and supported presentation fields can be restored; facts and URLs stay current.
      const copy = { ...kit.copy };
      for (const { id } of CAMPAIGN_CHANNELS) if (typeof match.copy?.[id] === 'string') copy[id] = match.copy[id].slice(0, 6000);
      const creatives = kit.creatives.map(original => {
        const edit = match.creatives.find((item: { id?: string }) => item?.id === original.id);
        if (!edit) return original;
        const revision = Number.isSafeInteger(edit.designRevision) && edit.designRevision >= 0 ? edit.designRevision : original.designRevision;
        const design = packageDesign(kit.id === 'studio-move' ? 'awareness' : 'conversion', revision);
        return { ...original, designRevision: revision, suggested_template: design.template, presetId: design.presetId, treatment: design.treatment,
          ...Object.fromEntries(['headline', 'detail', 'cta'].filter(key => typeof edit[key] === 'string').map(key => [key, edit[key].slice(0, 300)])),
          photoIndex: Number.isInteger(edit.photoIndex) && edit.photoIndex >= 0 && edit.photoIndex < STUDIO_PHOTOS.length ? edit.photoIndex : original.photoIndex };
      });
      return { ...kit, copy, creatives };
    });
  } catch { return defaults; }
}

function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function Graphic({ creative, size, nodeRef }: { creative: CampaignCreative; size: ExportSizeId; nodeRef?: (node: HTMLDivElement | null) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(280);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const photo = STUDIO_PHOTOS[creative.photoIndex]?.src ?? STUDIO_PHOTOS[0].src;
  return <div ref={host} className="min-w-0 w-full overflow-hidden"><PromoCanvas ref={nodeRef} slide={postToSlide(creative, photo)} sizeId={size} scale={Math.max(0.05, width / getExportSize(size).width)} /></div>;
}

export default function CampaignKitsTab({ onLoadPost }: { onLoadPost: (post: IncomingPost, photo: string, size: ExportSizeId) => void }) {
  const [kits, setKits] = useState(initialKits);
  const [selected, setSelected] = useState<CampaignId>('studio-move');
  const [size, setSize] = useState<ExportSizeId>('ig-square');
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [edit, setEdit] = useState<CampaignCreative | null>(null);
  const [editCopy, setEditCopy] = useState(false);
  const [render, setRender] = useState<{ creative: CampaignCreative; size: ExportSizeId } | null>(null);
  const exportNode = useRef<HTMLDivElement>(null);
  const exporting = useRef(false);
  const kit = kits.find(item => item.id === selected) ?? kits[0];

  function update(next: CampaignKit) { setKits(current => current.map(item => item.id === next.id ? next : item)); setDirty(true); }
  function refresh(item: CampaignCreative) {
    const revision = item.designRevision + 1;
    const design = packageDesign(selected === 'studio-move' ? 'awareness' : 'conversion', revision);
    update({ ...kit, creatives: kit.creatives.map(current => current.id === item.id ? { ...current, designRevision: revision, suggested_template: design.template, presetId: design.presetId, treatment: design.treatment } : current) });
  }
  function saveDraft() {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(kits)); setDirty(false); toast.success('Drafts saved on this device. Nothing sent.'); }
    catch { toast.error('Drafts could not be saved on this device. Download the copy to keep your changes.'); }
  }
  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); toast.success('Copied'); }
    catch { toast.error('Copying was blocked. Select the text or download the copy.'); }
  }
  async function exportGraphic(creative: CampaignCreative, exportSize: ExportSizeId) {
    setRender({ creative, size: exportSize });
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const node = exportNode.current;
    if (!node) throw new Error('The graphic is not ready. Try again.');
    await Promise.all(Array.from(node.querySelectorAll('img')).map(image => image.decode()));
    return exportNodeToBlob(node, { sizeId: exportSize, format: 'image/png', preserveDimensions: true });
  }
  async function download(creative?: CampaignCreative) {
    if (exporting.current) return;
    exporting.current = true; setBusy(creative?.id ?? 'all'); setProgress(0);
    try {
      if (creative) {
        const { blob } = await exportGraphic(creative, size);
        saveFile(blob, `${kit.id}-${creative.id}-${size}.png`);
      } else {
        const files: Record<string, Uint8Array> = { 'campaign-copy.txt': strToU8(campaignText(kit)) };
        let count = 0;
        for (const item of kit.creatives) for (const format of SIZES) {
          const { blob } = await exportGraphic(item, format.id);
          files[`${item.id}-${format.id}.png`] = new Uint8Array(await blob.arrayBuffer());
          setProgress(++count);
        }
        saveFile(new Blob([new Uint8Array(zipSync(files, { level: 0 })).buffer], { type: 'application/zip' }), `${kit.id}-campaign.zip`);
      }
      toast.success(creative ? 'Graphic downloaded' : 'Nine graphics and campaign copy downloaded');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'The download failed. Try again.'); }
    finally { exporting.current = false; setBusy(null); setRender(null); }
  }

  return <div className="space-y-6">
    <div className="flex flex-wrap gap-2" aria-label="Campaign set">{kits.map(item => <Button key={item.id} variant="outline" aria-pressed={selected === item.id} disabled={busy !== null} onClick={() => { setSelected(item.id); setEditCopy(false); }} className={selected === item.id ? 'border-primary bg-highlight text-highlight-foreground' : ''}>{item.id === 'studio-move' ? '1. We’ve moved' : '2. Free intro'}</Button>)}</div>
    <section className="space-y-4 border-b pb-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2"><span className="app-kicker">Draft campaign · not connected for publishing</span><h2 className="font-hero text-2xl uppercase break-words">{kit.name}</h2><p className="text-sm text-muted-foreground">{kit.goal}</p></div>
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={saveDraft} disabled={!dirty || busy !== null}>{dirty ? <Save className="h-4 w-4" /> : <Check className="h-4 w-4" />}{dirty ? 'Save drafts' : 'Draft ready'}</Button><Button variant="gold" loading={busy === 'all'} loadingText={`Preparing ${progress}/9…`} disabled={busy !== null} onClick={() => download()}><Archive className="h-4 w-4" />Download campaign</Button></div>
      </div>
      <div className="grid gap-4 text-sm md:grid-cols-2"><div><span className="app-kicker">Audience</span><p className="mt-1 text-muted-foreground">{kit.audience}</p></div><div><span className="app-kicker">Rhythm</span><p className="mt-1 text-muted-foreground">{kit.cadence}</p></div></div>
      <p className="text-xs text-muted-foreground">No emails, enrollments or ads are sent. Review the selected photos before publishing; they may show the earlier studio.</p>
    </section>
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-heading font-semibold">Three creative angles</h3><div className="flex flex-wrap gap-1" aria-label="Graphic size">{SIZES.map(item => <Button key={item.id} size="sm" variant="outline" aria-pressed={size === item.id} disabled={busy !== null} onClick={() => setSize(item.id)} className={size === item.id ? 'bg-highlight text-highlight-foreground border-primary' : ''}>{item.label}</Button>)}</div></div>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{kit.creatives.map((item, index) => <article key={item.id} className="min-w-0 rounded-lg border bg-card text-foreground shadow-card overflow-hidden"><div className="p-3"><Graphic creative={item} size={size} /></div><div className="space-y-3 px-3 pb-4"><h4 className="font-heading text-sm font-semibold break-words">{index + 1}. {item.headline}</h4><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={busy !== null} onClick={() => setEdit(item)}><Pencil className="h-4 w-4" />Words / photo</Button><Button size="sm" variant="outline" loading={busy === item.id} loadingText="Saving…" disabled={busy !== null} onClick={() => download(item)}><Download className="h-4 w-4" />PNG</Button><WithTip tip="Try another curated design without changing the words or photo."><Button size="icon" variant="ghost" aria-label={`Refresh design ${index + 1}`} disabled={busy !== null} onClick={() => refresh(item)}><RotateCcw className="h-4 w-4" /></Button></WithTip></div><Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => onLoadPost(item, STUDIO_PHOTOS[item.photoIndex]?.src ?? STUDIO_PHOTOS[0].src, size)}><ExternalLink className="h-4 w-4" />Open in Design</Button></div></article>)}</div>
    </section>
    <section className="space-y-4 border-t pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-heading font-semibold">Channel copy & tracked links</h3><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={busy !== null} onClick={() => setEditCopy(!editCopy)}><Pencil className="h-4 w-4" />{editCopy ? 'Finish editing' : 'Edit copy'}</Button><Button variant="outline" size="sm" onClick={() => saveFile(new Blob([campaignText(kit)], { type: 'text/plain;charset=utf-8' }), `${kit.id}-copy.txt`)}><Download className="h-4 w-4" />Copy deck</Button></div></div>
      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-2">{CAMPAIGN_CHANNELS.map(channel => <div key={channel.id} className="min-w-0 space-y-3 border-b pb-5"><div className="flex items-center justify-between gap-3"><Label htmlFor={`campaign-${channel.id}`} className="font-semibold">{channel.label}</Label><WithTip tip={`Copy ${channel.label} text and tracked link.`}><Button size="icon" variant="ghost" aria-label={`Copy ${channel.label} campaign`} onClick={() => copy(`${kit.copy[channel.id]}\n\n${campaignLink(kit.id, channel.id)}`)}><Copy className="h-4 w-4" /></Button></WithTip></div>{editCopy ? <Textarea id={`campaign-${channel.id}`} aria-label={`${channel.label} campaign copy`} value={kit.copy[channel.id]} maxLength={6000} className="min-h-52" onChange={event => update({ ...kit, copy: { ...kit.copy, [channel.id]: event.target.value } })} /> : <p id={`campaign-${channel.id}`} className="text-sm text-muted-foreground whitespace-pre-line break-words leading-relaxed">{kit.copy[channel.id]}</p>}<div className="flex items-center gap-2"><a className="min-w-0 text-xs text-link break-all underline underline-offset-2" href={campaignLink(kit.id, channel.id)} target="_blank" rel="noopener noreferrer">{campaignLink(kit.id, channel.id)}</a><WithTip tip="Copy just the tracked campaign link."><Button size="icon" variant="ghost" className="shrink-0" aria-label={`Copy ${channel.label} link`} onClick={() => copy(campaignLink(kit.id, channel.id))}><Copy className="h-4 w-4" /></Button></WithTip></div></div>)}</div>
    </section>
    <Dialog open={edit !== null} onOpenChange={open => { if (!open) setEdit(null); }}><DialogContent className="max-h-[85dvh] overflow-y-auto"><DialogHeader><DialogTitle>Edit campaign graphic</DialogTitle></DialogHeader>{edit && <div className="space-y-4">{(['headline', 'detail', 'cta'] as const).map(field => <div key={field} className="space-y-2"><Label htmlFor={`graphic-${field}`}>{field === 'headline' ? 'Headline' : field === 'detail' ? 'Supporting line' : 'Call to action'}</Label><Input id={`graphic-${field}`} value={edit[field]} maxLength={field === 'headline' ? 38 : field === 'detail' ? 90 : 24} onChange={event => setEdit({ ...edit, [field]: event.target.value })} /></div>)}<div className="space-y-2"><span className="flex items-center gap-2 text-sm font-semibold"><Image className="h-4 w-4" />Studio photo</span><div className="grid grid-cols-3 gap-2">{STUDIO_PHOTOS.map((photo, index) => <WithTip key={photo.src} tip={photo.label}><Button variant="outline" aria-label={`Choose ${photo.label}`} aria-pressed={edit.photoIndex === index} className={`h-20 p-1 ${edit.photoIndex === index ? 'border-primary bg-highlight' : ''}`} onClick={() => setEdit({ ...edit, photoIndex: index })}><img src={photo.src} alt={photo.label} className="h-full w-full object-cover rounded" loading="lazy" /></Button></WithTip>)}</div></div><Button variant="gold" onClick={() => { update({ ...kit, creatives: kit.creatives.map(item => item.id === edit.id ? edit : item) }); setEdit(null); }}><Check className="h-4 w-4" />Keep changes</Button></div>}</DialogContent></Dialog>
    {render && <div aria-hidden="true" className="fixed -left-[10000px] top-0 pointer-events-none"><PromoCanvas ref={exportNode} slide={postToSlide(render.creative, STUDIO_PHOTOS[render.creative.photoIndex]?.src ?? STUDIO_PHOTOS[0].src)} sizeId={render.size} scale={1} /></div>}
    <div role="status" className="sr-only">{busy === 'all' ? `${progress} of 9 graphics prepared` : ''}</div>
  </div>;
}