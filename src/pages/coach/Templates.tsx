import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ClipboardList, Loader2, Monitor, Plus, Search } from 'lucide-react';
import CoachLayout from '@/components/coach/CoachLayout';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PresentDialog } from '@/components/workouts/PresentDialog';
import { SessionHistory } from '@/components/workouts/SessionHistory';
import { WorkoutCard } from '@/components/workouts/WorkoutCard';
import { useAuth } from '@/contexts/LazyAuthContext';
import { FOCUS_LABELS, LEVEL_LABELS, useFavoriteWorkouts, useTemplateUsage, useWorkoutActions, useWorkoutTemplates, type WorkoutTemplate } from '@/hooks/useWorkouts';
import { groupByClassType, hasFilters, LENGTH_FILTERS, matchesFilters, type LibraryFilters } from '@/lib/workoutLibrary';

const TABS = ['mine', 'favorites', 'studio', 'others', 'archived', 'history'] as const;
type Tab = (typeof TABS)[number];
type ListTab = Exclude<Tab, 'history'>;
const TAB_LABELS: Record<Tab, string> = { mine: 'Mine', favorites: 'Favourites', studio: 'Studio library', others: 'Other coaches', archived: 'Archived', history: 'Class log' };
const EMPTY: Record<ListTab, { title: string; hint: string }> = {
  mine: { title: 'You have not built a workout yet', hint: 'Start from the four-block class skeleton, or copy one from the studio library.' },
  favorites: { title: 'No favourites yet', hint: 'Tap the star on any workout to keep it one tap away here and at the top of the list when you present.' },
  studio: { title: 'Nothing is shared with the studio yet', hint: 'Set a published workout to “Studio shared” so every coach can present and copy it.' },
  others: { title: 'No other coach has a private workout', hint: 'Private workouts from other coaches appear here for admins only.' },
  archived: { title: 'Nothing is archived', hint: 'Archived workouts stay here. Past classes and assignments keep their version.' },
};
const FILTER_PARAMS = { focus: 'focus', level: 'level', classType: 'type', length: 'length' } as const;
const PAGE = 24;

export default function CoachTemplates() {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find(value => value === params.get('tab')) ?? 'mine';
  const filters: LibraryFilters = {
    term: params.get('q') ?? '', focus: params.get('focus') ?? 'all', level: params.get('level') ?? 'all',
    classType: params.get('type') ?? 'all', length: params.get('length') ?? 'all',
  };
  const filtering = hasFilters(filters);
  const setParam = (key: string, value: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (!value || value === 'all' || (key === 'tab' && value === 'mine')) next.delete(key); else next.set(key, value);
    return next;
  }, { replace: true });
  const clearFilters = () => setParams(previous => {
    const next = new URLSearchParams(previous);
    ['q', ...Object.values(FILTER_PARAMS)].forEach(key => next.delete(key));
    return next;
  }, { replace: true });

  const templates = useWorkoutTemplates();
  const usage = useTemplateUsage();
  const favorites = useFavoriteWorkouts();
  const { duplicate, archive, remove } = useWorkoutActions();
  const [presentId, setPresentId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'archive' | 'delete'; template: WorkoutTemplate } | null>(null);
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [tab, filters.term, filters.focus, filters.level, filters.classType, filters.length]);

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
  const classTypes = useMemo(
    () => [...new Set((templates.data ?? []).map(item => item.classType?.trim()).filter((value): value is string => Boolean(value)))].sort(),
    [templates.data],
  );

  const visibleTabs = TABS.filter(value => value !== 'others' || isAdmin);
  const shown = tab === 'history' ? [] : groups[tab].filter(item => matchesFilters(item, filters));
  const page = shown.slice(0, limit);
  // The studio library opens as collections: one tap narrows it to the workouts written for a class type.
  const collections = tab === 'studio' ? groupByClassType(groups.studio).filter(group => group.label !== 'Any class') : [];
  const selects: { key: keyof typeof FILTER_PARAMS; label: string; any: string; options: [string, string][] }[] = [
    { key: 'focus', label: 'Filter by focus', any: 'Any focus', options: Object.entries(FOCUS_LABELS) },
    { key: 'level', label: 'Filter by level', any: 'Any level', options: Object.entries(LEVEL_LABELS) },
    { key: 'classType', label: 'Filter by class type', any: 'Any class', options: classTypes.map(value => [value, value]) },
    { key: 'length', label: 'Filter by length', any: 'Any length', options: Object.entries(LENGTH_FILTERS).map(([value, range]) => [value, range.label]) },
  ];

  return (
    <>
      <SEO title="Workouts" description="Build reusable class workouts and present them on the studio screen." />
      <CoachLayout>
        <div className="space-y-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="font-hero text-3xl uppercase md:text-4xl">Workouts</h1>
              <p className="mt-1 text-muted-foreground">Build a class once, reuse it, and run it on the studio screen from your phone.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="h-11" asChild><Link to="/coach/display"><Monitor className="mr-2 h-4 w-4" />Studio screen</Link></Button>
              <Button className="h-11" asChild><Link to="/coach/templates/builder"><Plus className="mr-2 h-4 w-4" />New workout</Link></Button>
            </div>
          </div>

          <Tabs value={tab} onValueChange={value => setParam('tab', value)}>
            <TabsList className="h-auto flex-wrap justify-start">
              {visibleTabs.map(value => (
                <TabsTrigger key={value} value={value} className="min-h-10">
                  {TAB_LABELS[value]}{value !== 'history' && templates.data ? <span className="ml-1.5 text-xs text-muted-foreground">{groups[value].length}</span> : null}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          {tab === 'history' ? <SessionHistory /> : (
            <>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_repeat(4,9.5rem)]">
                <div className="relative sm:col-span-2 xl:col-span-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input value={filters.term} onChange={event => setParam('q', event.target.value)} placeholder="Search workouts" aria-label="Search workouts" className="h-11 bg-background pl-9" />
                </div>
                {selects.filter(select => select.options.length > 0).map(select => (
                  <Select key={select.key} value={filters[select.key]} onValueChange={value => setParam(FILTER_PARAMS[select.key], value)}>
                    <SelectTrigger className="h-11 bg-background" aria-label={select.label}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{select.any}</SelectItem>
                      {select.options.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                ))}
              </div>

              {collections.length > 1 && (
                <div role="group" aria-label="Collections by class type" className="flex flex-wrap gap-2">
                  {collections.map(collection => {
                    const active = filters.classType === collection.label;
                    return (
                      <button
                        key={collection.label} type="button" aria-pressed={active}
                        onClick={() => setParam(FILTER_PARAMS.classType, active ? 'all' : collection.label)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-background px-4 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                      >
                        {collection.label}<span className="text-xs tabular-nums opacity-70">{collection.items.length}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {templates.isLoading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading workouts" /></div>}
              {templates.isError && <p role="alert" className="text-destructive">Workouts could not be loaded. Check your connection and reload the page.</p>}

              {templates.data && shown.length === 0 && (
                <Card className="shadow-card">
                  <CardContent className="py-12 text-center">
                    <ClipboardList className="mx-auto mb-4 h-12 w-12 text-muted-foreground" aria-hidden />
                    <p className="font-medium">{filtering ? 'No workout matches your search' : EMPTY[tab].title}</p>
                    <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{filtering ? 'Clear the search and filters to see every workout in this list.' : EMPTY[tab].hint}</p>
                    <div className="mt-5 flex flex-wrap justify-center gap-2">
                      {filtering && <Button variant="outline" className="h-11" onClick={clearFilters}>Clear search and filters</Button>}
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
      </CoachLayout>
    </>
  );
}
