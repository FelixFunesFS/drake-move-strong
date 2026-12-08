import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ClipboardList, Loader2, Monitor, Plus, Search, X } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { WithTip } from '@/components/ui/info-tip';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PresentDialog } from '@/components/workouts/PresentDialog';
import { SessionHistory } from '@/components/workouts/SessionHistory';
import { WorkoutCard } from '@/components/workouts/WorkoutCard';
import { useAuth } from '@/contexts/LazyAuthContext';
import { useFavoriteWorkouts, useTemplateUsage, useWorkoutActions, useWorkoutTemplates, type WorkoutTemplate } from '@/hooks/useWorkouts';
import { matchesWorkoutSearch } from '@/lib/workoutLibrary';

const TABS = ['mine', 'favorites', 'studio', 'others', 'archived', 'history'] as const;
type Tab = (typeof TABS)[number];
type ListTab = Exclude<Tab, 'history'>;
const TAB_LABELS: Record<Tab, string> = { mine: 'My workouts', favorites: 'Favourites', studio: 'Studio library', others: 'Other coaches', archived: 'Archived', history: 'Class log' };
const EMPTY: Record<ListTab, { title: string; hint: string }> = {
  mine: { title: 'You have not built a workout yet', hint: 'Start from the four-block class skeleton, or copy one from the studio library.' },
  favorites: { title: 'No favourites yet', hint: 'Tap the star on any workout to keep it one tap away here and at the top of the list when you present.' },
  studio: { title: 'Nothing is shared with the studio yet', hint: 'Set a published workout to “Studio shared” so every coach can present and copy it.' },
  others: { title: 'No other coach has a private workout', hint: 'Private workouts from other coaches appear here for admins only.' },
  archived: { title: 'Nothing is archived', hint: 'Archived workouts stay here. Past classes and assignments keep their version.' },
};
const PAGE = 24;

export default function CoachTemplates() {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find(value => value === params.get('tab')) ?? 'mine';
  const term = params.get('q') ?? '';
  const filtering = Boolean(term.trim());
  const setParam = (key: string, value: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (!value || value === 'all' || (key === 'tab' && value === 'mine')) next.delete(key); else next.set(key, value);
    return next;
  }, { replace: true });
  const clearSearch = () => setParams(previous => {
    const next = new URLSearchParams(previous);
    ['q', 'focus', 'level', 'type', 'length'].forEach(key => next.delete(key));
    return next;
  }, { replace: true });

  const templates = useWorkoutTemplates();
  const usage = useTemplateUsage();
  const favorites = useFavoriteWorkouts();
  const { duplicate, archive, remove } = useWorkoutActions();
  const [presentId, setPresentId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'archive' | 'delete'; template: WorkoutTemplate } | null>(null);
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [tab, term]);

  const groups = useMemo(() => {
    const all = templates.data ?? [];
    const inLibrary = (item: WorkoutTemplate) => item.visibility !== 'private' && item.status === 'published';
    return {
      mine: all.filter(item => item.ownerId === user?.id && item.status !== 'archived'),
      favorites: all.filter(item => favorites.ids.has(item.id) && item.status !== 'archived'),
      studio: all.filter(inLibrary),
      others: all.filter(item => item.ownerId !== user?.id && item.status !== 'archived' && !inLibrary(item)),
      archived: all.filter(item => item.status === 'archived'),
    } satisfies Record<ListTab, WorkoutTemplate[]>;
  }, [templates.data, user?.id, favorites.ids]);
  const visibleTabs = ['mine', 'favorites', 'studio', 'history'] as const;
  const shown = tab === 'history' ? [] : groups[tab].filter(item => matchesWorkoutSearch(item, term));
  const page = shown.slice(0, limit);

  return (
    <>
      <SEO title="Workouts" description="Build reusable class workouts and present them on the studio screen." />
      <>
        <div className="space-y-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0 md:flex-1">
              <div className="flex items-center justify-between gap-4"><h1 className="font-hero text-3xl uppercase md:text-4xl">Workouts</h1>            <Select value={tab === 'archived' || tab === 'others' ? tab : ''} onValueChange={value => setParam('tab', value)}>
              <SelectTrigger aria-label="More workout lists" className="h-11 w-auto gap-2"><SelectValue placeholder="More" /></SelectTrigger>
              <SelectContent><SelectItem value="archived">Archived</SelectItem>{isAdmin && <SelectItem value="others">Other coaches</SelectItem>}</SelectContent>
            </Select></div>

            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="h-11" asChild><Link to="/coach/display"><Monitor className="mr-2 h-4 w-4" />Studio screen</Link></Button>
              <Button className="h-11" asChild><Link to="/coach/templates/builder"><Plus className="mr-2 h-4 w-4" />New workout</Link></Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Tabs value={tab} onValueChange={value => setParam('tab', value)} className="min-w-0 flex-1">
              <TabsList className="grid h-auto w-full grid-cols-4">
                {visibleTabs.map(value => <TabsTrigger key={value} value={value} className="min-h-11 px-1 text-xs sm:px-3 sm:text-sm">{value === 'mine' ? 'Mine' : value === 'studio' ? 'Library' : value === 'history' ? 'Log' : 'Favourites'}</TabsTrigger>)}
              </TabsList>
            </Tabs>

          </div>

          {tab === 'history' ? <SessionHistory /> : (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input value={term} onChange={event => setParam('q', event.target.value)} placeholder="Search workouts" aria-label="Search workouts" className="h-12 bg-background pl-9 pr-12" />
                {term && <WithTip tip="Clear search"><Button variant="ghost" size="icon" aria-label="Clear search" onClick={clearSearch} className="absolute right-0.5 top-1/2 h-11 w-11 -translate-y-1/2"><X /></Button></WithTip>}
              </div>
              {(tab === 'archived' || tab === 'others') && <h2 className="font-heading text-lg">{TAB_LABELS[tab]}</h2>}

              {templates.isLoading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading workouts" /></div>}
              {templates.isError && <p role="alert" className="text-destructive">Workouts could not be loaded. Check your connection and reload the page.</p>}

              {templates.data && shown.length === 0 && (
                <Card className="shadow-card">
                  <CardContent className="py-12 text-center">
                    <ClipboardList className="mx-auto mb-4 h-12 w-12 text-muted-foreground" aria-hidden />
                    <p className="font-medium">{filtering ? 'No workout matches your search' : EMPTY[tab].title}</p>
                    <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{filtering ? 'No matches in this list.' : EMPTY[tab].hint}</p>
                    <div className="mt-5 flex flex-wrap justify-center gap-2">
                      {filtering && <Button variant="outline" className="h-11" onClick={clearSearch}>Clear search</Button>}
                      {!filtering && tab === 'mine' && <Button className="h-11" asChild><Link to="/coach/templates/builder"><Plus className="mr-2 h-4 w-4" />New workout</Link></Button>}
                      {!filtering && (tab === 'mine' || tab === 'favorites') && groups.studio.length > 0 && <Button variant="outline" className="h-11" onClick={() => setParam('tab', 'studio')}>Browse the studio library</Button>}
                    </div>
                  </CardContent>
                </Card>
              )}

              <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {page.map(item => (
                  <li key={item.id}>
                    <WorkoutCard
                      item={item} userId={user?.id} isAdmin={isAdmin}
                      usage={usage.data?.get(item.id)} favorite={favorites.ids.has(item.id)} busy={duplicate.isPending || archive.isPending}
                      pendingAction={duplicate.isPending && duplicate.variables === item.id ? 'copy' : archive.isPending && archive.variables?.id === item.id ? 'restore' : undefined}
                      onFavorite={on => favorites.toggle(item.id, on)}
                      onPresent={() => setPresentId(item.id)}
                      onCopy={() => duplicate.mutate(item.id, { onSuccess: id => navigate(`/coach/templates/builder/${id}`) })}
                      onRestore={() => archive.mutate({ id: item.id, archived: false })}
                      onArchive={() => setConfirm({ kind: 'archive', template: item })}
                      onDelete={() => setConfirm({ kind: 'delete', template: item })}
                    />
                  </li>
                ))}
              </ul>
              {shown.length > limit && (
                <div className="flex justify-center">
                  <Button variant="outline" className="h-11" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, shown.length - limit)} more of {shown.length}</Button>
                </div>
              )}
            </>
          )}
        </div>

        <PresentDialog open={Boolean(presentId)} onOpenChange={open => { if (!open) setPresentId(null); }} templateId={presentId} />
        <ConfirmDialog
          open={Boolean(confirm)}
          onOpenChange={open => { if (!open) setConfirm(null); }}
          title={confirm?.kind === 'delete' ? 'Delete this draft?' : 'Archive this workout?'}
          description={confirm?.kind === 'delete'
            ? `“${confirm.template.name}” was never published, so it is removed for good.`
            : `“${confirm?.template.name}” leaves the lists and can no longer be presented or assigned. Past classes and member assignments keep the version they used. You can restore it any time.`}
          confirmLabel={confirm?.kind === 'delete' ? 'Delete draft' : 'Archive'}
          destructive={confirm?.kind === 'delete'}
          busy={archive.isPending || remove.isPending}
          onConfirm={() => {
            if (!confirm) return;
            const done = { onSettled: () => setConfirm(null) };
            if (confirm.kind === 'delete') remove.mutate(confirm.template.id, done); else archive.mutate({ id: confirm.template.id, archived: true }, done);
          }}
        />
      </>
    </>
  );
}
