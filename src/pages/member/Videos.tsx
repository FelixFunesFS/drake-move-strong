import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/LazyAuthContext";
import { useContentAccess } from "@/hooks/useContentAccess";
import VideoCard from "@/components/video/VideoCard";
import VideoFilters from "@/components/video/VideoFilters";
import { Skeleton } from "@/components/ui/skeleton";
import { PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function MemberVideos() {
  const { user } = useAuth();
  const { canAccessVideo } = useContentAccess();
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string | null>(null);
  const [view, setView] = useState('all');
  const [visibleCount, setVisibleCount] = useState(9);
  const resetPage = () => setVisibleCount(9);

  // Fetch categories
  const { data: categories = [] } = useQuery({
    queryKey: ['video-categories'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('video_categories')
        .select('*')
        .eq('is_active', true)
        .is('archived_at', null)
        .order('sort_order');
      
      if (error) throw error;
      return data;
    }
  });

  // Fetch videos
  const { data: videos = [], isLoading: videosLoading } = useQuery({
    queryKey: ['videos', selectedCategory, selectedDifficulty, searchQuery],
    queryFn: async () => {
      let query = supabase
        .from('videos')
        .select(`
          *,
          category:video_categories(id, name, slug)
        `)
        .eq('is_active', true)
        .is('archived_at', null)
        .order('sort_order')
        .order('created_at', { ascending: false });

      if (selectedCategory) {
        const cat = categories.find(c => c.slug === selectedCategory);
        if (cat) query = query.eq('category_id', cat.id);
      }

      if (selectedDifficulty) {
        query = query.eq('difficulty_level', selectedDifficulty as 'beginner' | 'intermediate' | 'advanced' | 'all_levels');
      }

      if (searchQuery) {
        query = query.or(`title.ilike.%${searchQuery}%,description.ilike.%${searchQuery}%`);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    enabled: categories.length > 0 || !selectedCategory
  });

  // Fetch user's video progress
  const { data: progressMap = {} } = useQuery({
    queryKey: ['video-progress', user?.id],
    queryFn: async () => {
      if (!user?.id) return {};
      
      const { data, error } = await supabase
        .from('video_progress')
        .select('*')
        .eq('user_id', user.id);
      
      if (error) throw error;
      
      return data.reduce((acc, p) => {
        acc[p.video_id] = p;
        return acc;
      }, {} as Record<string, typeof data[0]>);
    },
    enabled: !!user?.id
  });

  // Featured videos
  const featuredVideos = videos.filter(v => v.is_featured);

  // Continue watching (videos with progress but not completed)
  const continueWatching = videos.filter(v => {
    const progress = progressMap[v.id];
    return progress && !progress.completed && progress.watched_seconds > 0;
  });

  const visibleVideos = view === 'featured' ? featuredVideos : view === 'continue' ? continueWatching : videos;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-hero text-3xl uppercase">Video Library</h1>
        <p className="mt-1 text-muted-foreground">Tutorials, workouts and your saved progress.</p>
      </header>
      <Tabs value={view} onValueChange={value => { setView(value); resetPage(); }}>
        <TabsList aria-label="Video collections" className="grid h-auto w-full grid-cols-3">
          <TabsTrigger value="all" className="min-h-11 px-1">All videos</TabsTrigger>
          <TabsTrigger value="continue" className="min-h-11 px-1">Continue</TabsTrigger>
          <TabsTrigger value="featured" className="min-h-11 px-1">Featured</TabsTrigger>
        </TabsList>
      <VideoFilters
        categories={categories}
        selectedCategory={selectedCategory}
        onCategoryChange={value => { setSelectedCategory(value); resetPage(); }}
        searchQuery={searchQuery}
        onSearchChange={value => { setSearchQuery(value); resetPage(); }}
        selectedDifficulty={selectedDifficulty}
        onDifficultyChange={value => { setSelectedDifficulty(value); resetPage(); }}
        className="mt-4"
      />
      <TabsContent value={view} className="mt-5">
      <section aria-label={view === 'continue' ? 'Continue watching' : view === 'featured' ? 'Featured videos' : 'All videos'} aria-live="polite" aria-busy={videosLoading}>
        {videosLoading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map(i => <div key={i} className="space-y-3"><Skeleton className="aspect-video w-full rounded-xl" /><Skeleton className="h-5 w-3/4" /></div>)}
          </div>
        ) : visibleVideos.length === 0 ? (
          <div className="py-10 text-center">
            <PlayCircle className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
            <p className="text-muted-foreground">{searchQuery || selectedCategory || selectedDifficulty ? 'No videos match these filters.' : view === 'continue' ? 'No unfinished videos yet.' : view === 'featured' ? 'No featured videos yet.' : 'No videos available yet.'}</p>
          </div>
        ) : (
          <>
            <p className="mb-3 text-xs text-muted-foreground">{visibleVideos.length} video{visibleVideos.length === 1 ? '' : 's'}{selectedCategory ? ` · ${categories.find(category => category.slug === selectedCategory)?.name ?? ''}` : ''}</p>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {visibleVideos.slice(0, visibleCount).map(video => <VideoCard key={video.id} video={{ ...video, access_level: video.access_level as 'public' | 'member' | 'vip', category: video.category }} progress={progressMap[video.id]} canAccess={canAccessVideo(video.access_level as 'public' | 'member' | 'vip')} />)}
            </div>
            {visibleVideos.length > visibleCount && <Button variant="outline" className="mt-5 w-full" onClick={() => setVisibleCount(count => count + 9)}>Show more</Button>}
          </>
        )}
      </section>
      </TabsContent>
      </Tabs>
    </div>
  );
}
