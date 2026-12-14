import { lazy, Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Clapperboard, Megaphone, PenLine, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { WithTip } from '@/components/ui/info-tip';
import { usePromoDeck } from '@/components/admin/promo/deck';
import { PromoStudio } from '@/components/admin/promo/PromoStudio';

// Creation tools load only when opened, so the design studio opens quickly.
const ContentPackageTab = lazy(() => import('@/components/admin/promo/ContentPackageTab'));
const CaptionWriterTab = lazy(() => import('@/components/admin/promo/CaptionWriterTab'));
const CampaignKitsTab = lazy(() => import('@/components/admin/promo/CampaignKitsTab'));
const VideoStudio = lazy(() => import('@/components/admin/promo/VideoStudio'));

const TABS = ['design', 'video', 'campaigns', 'packages', 'captions'] as const;
type TabId = (typeof TABS)[number];

const STEPS = ['Pick a layout and size', 'Choose colours and a studio photo', 'Edit the words, then download or get a link'];

const INTRO: Record<TabId, string> = {
  design: 'Branded images for posts, stories, carousels, emails and link previews.',
  video: 'Turn real studio footage into branded Reels, Stories and posts.',
  campaigns: 'Move announcement and free-intro campaigns, ready for review.',
  packages: 'Your campaign graphics and captions, ready to review.',
  captions: 'Turn a blog post, a YouTube video or your own notes into captions written for each network.',
};

function TabLoading() {
  return (
    <div role="status" aria-label="Loading" className="grid gap-4 lg:grid-cols-2">
      <div className="h-64 animate-pulse rounded-xl bg-muted" />
      <div className="h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}

export default function SocialGraphics() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab: TabId = TABS.includes(requested as TabId) ? (requested as TabId) : 'design';
  // The design lives here so it survives a visit to the other tabs and back.
  const deck = usePromoDeck();
  // A writing tab stays in place once opened, so generated posts are still there after a look at Design.
  const [opened, setOpened] = useState<Record<TabId, boolean>>({ design: true, video: tab === 'video', campaigns: tab === 'campaigns', packages: tab === 'packages', captions: tab === 'captions' });
  useEffect(() => {
    setOpened((current) => (current[tab] ? current : { ...current, [tab]: true }));
  }, [tab]);

  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <div>
          <h1 className="font-hero text-2xl uppercase tracking-wide">Social Graphics</h1>
          <p className="text-sm text-muted-foreground">{INTRO[tab]}</p>
        </div>
        {tab === 'design' && (
          <ol aria-label="How it works" className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
            {STEPS.map((step, index) => (
              <li key={step} className="flex items-center gap-1.5">
                <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-full bg-highlight text-[11px] font-bold text-highlight-foreground">{index + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        )}
      </header>

      <Tabs value={tab} onValueChange={(value) => setParams(value === 'design' ? {} : { tab: value }, { replace: true })} className="w-full">
        <TabsList className="h-auto max-w-full flex-wrap justify-start">
          <WithTip tip="Build the image: layout, colours, photo and words.">
            <TabsTrigger value="design">Design</TabsTrigger>
          </WithTip>
          <WithTip tip="Create a branded Reel, Story or post from real Drive footage. Trim, add motion and words, then download.">
            <TabsTrigger value="video" className="gap-1.5"><Clapperboard className="h-3.5 w-3.5" />Video</TabsTrigger>
          </WithTip>
          <WithTip tip="Two complete draft campaigns with graphics, captions and tracked links.">
            <TabsTrigger value="campaigns" className="gap-1.5"><Megaphone className="h-3.5 w-3.5" />Campaign kits</TabsTrigger>
          </WithTip>
          <WithTip tip="Creates complete branded graphics and captions. Download PNGs or the full ZIP; refresh a design without regenerating the writing.">
            <TabsTrigger value="packages" className="gap-1.5"><Sparkles className="h-3.5 w-3.5" /><span className="sm:hidden">AI packages</span><span className="hidden sm:inline">AI content packages</span></TabsTrigger>
          </WithTip>
          <WithTip tip="Writes the caption text for Instagram, Facebook, LinkedIn and X from a blog post, a video or your notes.">
            <TabsTrigger value="captions" className="gap-1.5"><PenLine className="h-3.5 w-3.5" />Captions</TabsTrigger>
          </WithTip>
        </TabsList>
        <TabsContent value="design" className="mt-4">
          <PromoStudio deck={deck} />
        </TabsContent>
        {opened.video && (
          <TabsContent value="video" className="mt-4">
            <Suspense fallback={<TabLoading />}>
              <VideoStudio />
            </Suspense>
          </TabsContent>
        )}
        {opened.campaigns && (
          <TabsContent value="campaigns" forceMount className="mt-4 data-[state=inactive]:hidden">
            <Suspense fallback={<TabLoading />}>
              <CampaignKitsTab onLoadPost={(post, photo, size) => {
                deck.loadPost(post, photo);
                deck.setSizeId(size);
                setParams({}, { replace: true });
                toast.success('Campaign graphic opened in Design.');
              }} />
            </Suspense>
          </TabsContent>
        )}
        {opened.packages && (
          <TabsContent value="packages" forceMount className="mt-4 data-[state=inactive]:hidden">
            <Suspense fallback={<TabLoading />}>
              <ContentPackageTab
                onLoadPost={(post, imageUrl) => {
                  deck.loadPost(post, imageUrl);
                  setParams({}, { replace: true });
                  toast.success('Loaded into Design. Adjust the words and photo, then download.');
                }}
              />
            </Suspense>
          </TabsContent>
        )}
        {opened.captions && (
          <TabsContent value="captions" forceMount className="mt-4 data-[state=inactive]:hidden">
            <Suspense fallback={<TabLoading />}>
              <CaptionWriterTab />
            </Suspense>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
