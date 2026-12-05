import { useSearchParams } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ContentPackageTab from '@/components/admin/promo/ContentPackageTab';
import { usePromoDeck } from '@/components/admin/promo/deck';
import { PromoStudio } from '@/components/admin/promo/PromoStudio';

const STEPS = ['Pick a layout and size', 'Choose colours and a studio photo', 'Edit the words, then download or get a link'];

export default function SocialGraphics() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'packages' ? 'packages' : 'design';
  // The design lives here so it survives a visit to the AI tab and back.
  const deck = usePromoDeck();

  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <div>
          <h1 className="font-hero text-2xl uppercase tracking-wide">Social Graphics</h1>
          <p className="text-sm text-muted-foreground">Branded images for posts, stories, carousels, emails and link previews.</p>
        </div>
        <ol aria-label="How it works" className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
          {STEPS.map((step, index) => (
            <li key={step} className="flex items-center gap-1.5">
              <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-full bg-highlight text-[11px] font-bold text-highlight-foreground">{index + 1}</span>
              {step}
            </li>
          ))}
        </ol>
      </header>

      <Tabs value={tab} onValueChange={(value) => setParams(value === 'packages' ? { tab: 'packages' } : {}, { replace: true })} className="w-full">
        <TabsList>
          <TabsTrigger value="design">Design</TabsTrigger>
          <TabsTrigger value="packages" className="gap-1.5"><Sparkles className="h-3.5 w-3.5" />AI content packages</TabsTrigger>
        </TabsList>
        <TabsContent value="design" className="mt-4">
          <PromoStudio deck={deck} />
        </TabsContent>
        <TabsContent value="packages" className="mt-4">
          <ContentPackageTab
            onLoadPost={(post, imageUrl) => {
              deck.loadPost(post, imageUrl);
              setParams({}, { replace: true });
              toast.success('Loaded into Design. Adjust the words and photo, then download.');
            }}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
