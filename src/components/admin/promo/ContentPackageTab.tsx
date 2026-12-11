import { forwardRef, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sparkles, Copy, ExternalLink, Download, RotateCcw, Archive } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { zipSync, strToU8 } from 'fflate';
import { exportNodeToBlob } from '@/lib/graphics/export';
import { STUDIO_PHOTOS } from './photos';
import { getTemplate } from './types';
import { PromoCanvas } from './PromoCanvas';
import { packageDesign, postToSlide, type IncomingPost } from './packageDesign';

export interface PackagePost extends IncomingPost {
  number: number;
  caption_ig: string;
  caption_fb: string;
  caption_linkedin: string;
  hashtags: string[];
  image_prompt: string;
  suggested_photo_tags: string[];
  matchedPhotoIndex?: number;
  designRevision?: number;
}

interface ContentPackageTabProps {
  onLoadPost: (post: PackagePost, imageUrl?: string) => void;
}

const CAMPAIGN_GOALS = [
  { id: 'conversion', label: 'Conversion' },
  { id: 'awareness', label: 'Awareness' },
  { id: 'education', label: 'Education' },
  { id: 'community', label: 'Community' },
  { id: 'retention', label: 'Retention' },
];
const PACKAGE_SIZES = [10, 20, 30];

const matchPhoto = (tags: string[], index: number): number => {
  const scored = STUDIO_PHOTOS.map((photo, idx) => ({ idx, score: tags.filter(tag => photo.label.toLowerCase().includes(tag.toLowerCase())).length }));
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.score > 0 ? scored[0].idx : index % STUDIO_PHOTOS.length;
};
const photoFor = (post: PackagePost) => STUDIO_PHOTOS[post.matchedPhotoIndex ?? 0]?.src ?? STUDIO_PHOTOS[0].src;

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const PackageGraphic = forwardRef<HTMLDivElement, { post: PackagePost }>(({ post }, ref) => {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(280);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return <div ref={host} className="w-full min-w-0 overflow-hidden">
    <PromoCanvas ref={ref} slide={postToSlide(post, photoFor(post))} sizeId="ig-post" scale={Math.max(0.05, width / 1080)} />
  </div>;
});
PackageGraphic.displayName = 'PackageGraphic';

export default function ContentPackageTab({ onLoadPost }: ContentPackageTabProps) {
  const [goal, setGoal] = useState('conversion');
  const [generatedGoal, setGeneratedGoal] = useState('conversion');
  const [packageSize, setPackageSize] = useState(10);
  const [posts, setPosts] = useState<PackagePost[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<number | 'all' | null>(null);
  const [progress, setProgress] = useState(0);
  const nodes = useRef(new Map<number, HTMLDivElement>());
  const pending = useRef(false);

  const generatePackage = async () => {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('generate-content-package', { body: { goal, packageSize } });
      if (error) throw error;
      if (!Array.isArray(data?.posts) || !data.posts.length) throw new Error('No posts returned. Try another campaign goal.');
      const enriched = data.posts.slice(0, packageSize).map((post: PackagePost, index: number) => {
        const design = packageDesign(goal, index);
        return { ...post, number: index + 1, suggested_template: design.template, presetId: design.presetId, treatment: design.treatment,
          matchedPhotoIndex: matchPhoto(post.suggested_photo_tags ?? [], index), designRevision: index };
      });
      setGeneratedGoal(goal);
      setPosts(enriched);
      toast.success(`${enriched.length} posts ready to review and download`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The package could not be generated. Try again.');
    } finally { setLoading(false); pending.current = false; }
  };

  const renderPost = async (index: number) => {
    const node = nodes.current.get(index);
    if (!node) throw new Error('The graphic is not ready yet. Try again in a moment.');
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    await Promise.all(Array.from(node.querySelectorAll('img')).map(async image => {
      await image.decode();
      if (!image.naturalWidth) throw new Error('A studio photo could not be loaded. Try again.');
    }));
    return exportNodeToBlob(node, { sizeId: 'ig-post', format: 'image/png' });
  };

  const download = async (index: number | 'all') => {
    if (pending.current) return;
    pending.current = true;
    setBusy(index);
    setProgress(0);
    try {
      if (index === 'all') {
        const files: Record<string, Uint8Array> = {};
        for (let at = 0; at < posts.length; at++) {
          const { blob } = await renderPost(at);
          const prefix = `drake-post-${String(at + 1).padStart(2, '0')}`;
          files[`${prefix}.png`] = new Uint8Array(await blob.arrayBuffer());
          const post = posts[at];
          files[`${prefix}-captions.txt`] = strToU8(`${post.headline}\n\nInstagram\n${post.caption_ig}\n\nFacebook\n${post.caption_fb}\n\nLinkedIn\n${post.caption_linkedin}\n\n${(post.hashtags ?? []).map(tag => '#' + tag).join(' ')}`);
          setProgress(at + 1);
        }
        const zipped = zipSync(files, { level: 0 });
        saveBlob(new Blob([new Uint8Array(zipped).buffer], { type: 'application/zip' }), 'drake-content-package.zip');
      } else {
        const { blob } = await renderPost(index);
        saveBlob(blob, `drake-post-${String(index + 1).padStart(2, '0')}.png`);
      }
      toast.success(index === 'all' ? 'Graphics and captions saved together' : 'Graphic saved to your downloads');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The download could not be prepared. Try again.');
    } finally { setBusy(null); pending.current = false; }
  };

  const refreshDesign = (index: number) => {
    setPosts(previous => previous.map((post, at) => {
      if (at !== index) return post;
      const revision = (post.designRevision ?? index) + 1;
      const next = packageDesign(generatedGoal, revision);
      return { ...post, designRevision: revision, suggested_template: next.template, presetId: next.presetId, treatment: next.treatment };
    }));
  };

  const copyCaption = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast.success('Caption copied'); }
    catch { toast.error('Your browser blocked copying. Select the caption and copy it.'); }
  };

  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-2">
        <span className="app-kicker">Campaign goal</span>
        <div className="flex flex-wrap gap-2">{CAMPAIGN_GOALS.map(item => <Button key={item.id} variant="outline" size="sm" aria-pressed={goal === item.id} disabled={loading || busy !== null} onClick={() => setGoal(item.id)} className={goal === item.id ? 'border-primary bg-highlight text-highlight-foreground' : ''}>{item.label}</Button>)}</div>
      </div>
      <div className="space-y-2">
        <span className="app-kicker">Posts</span>
        <div className="flex gap-2">{PACKAGE_SIZES.map(size => <Button key={size} variant="outline" size="sm" aria-pressed={packageSize === size} disabled={loading || busy !== null} onClick={() => setPackageSize(size)} className={packageSize === size ? 'border-primary bg-highlight text-highlight-foreground' : ''}>{size}</Button>)}</div>
      </div>
    </div>
    <Button loading={loading} loadingText="Creating your package…" onClick={generatePackage} disabled={loading || busy !== null} variant="gold" className="w-full sm:w-auto"><Sparkles className="h-4 w-4" />Generate {packageSize} posts</Button>
    {posts.length > 0 && <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <h3 className="text-base font-semibold">Your package <span className="text-muted-foreground">· {posts.length} posts</span></h3>
        <Button variant="outline" loading={busy === 'all'} loadingText={`Preparing ${progress}/${posts.length}…`} disabled={busy !== null || loading} onClick={() => download('all')}><Archive className="h-4 w-4" />Download package</Button>
      </div>
      <div aria-live="polite" className="sr-only">{busy === 'all' ? `${progress} of ${posts.length} graphics prepared` : ''}</div>
      <div className="grid gap-5 xl:grid-cols-2">{posts.map((post, index) => <article key={post.number} className="min-w-0 overflow-hidden rounded-lg border bg-card text-foreground shadow-card">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="app-kicker">Post {post.number}</span>
          <span className="text-xs text-muted-foreground">{getTemplate(post.suggested_template).label}</span>
        </div>
        <div className="grid min-w-0 gap-4 px-4 pb-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-3">
            <PackageGraphic post={post} ref={node => { if (node) nodes.current.set(index, node); else nodes.current.delete(index); }} />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" loading={busy === index} loadingText="Saving…" disabled={busy !== null || loading} onClick={() => download(index)}><Download className="h-4 w-4" />PNG</Button>
              <Button size="sm" variant="ghost" disabled={busy !== null || loading} onClick={() => refreshDesign(index)} title="Try another layout and style; your words and photo stay unchanged"><RotateCcw className="h-4 w-4" />Refresh design</Button>
            </div>
            <Button size="sm" variant="outline" disabled={busy !== null || loading} onClick={() => onLoadPost(post, photoFor(post))}><ExternalLink className="h-4 w-4" />Edit graphic</Button>
          </div>
          <div className="min-w-0 space-y-4 break-words">{[
            { label: 'Instagram', text: post.caption_ig }, { label: 'Facebook', text: post.caption_fb }, { label: 'LinkedIn', text: post.caption_linkedin },
          ].map(caption => <div key={caption.label} className="space-y-1.5 border-b pb-3 last:border-0">
            <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold">{caption.label}</span><Button variant="ghost" size="icon" aria-label={`Copy ${caption.label} caption for post ${post.number}`} onClick={() => copyCaption(caption.text)}><Copy className="h-3.5 w-3.5" /></Button></div>
            <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">{caption.text}</p>
          </div>)}
          {post.hashtags?.length > 0 && <p className="text-xs leading-relaxed text-link">{post.hashtags.map(tag => '#' + tag).join(' ')}</p>}
          </div>
        </div>
      </article>)}</div>
    </>}
  </div>;
}
