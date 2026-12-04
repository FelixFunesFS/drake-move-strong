import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, ArchiveRestore, ClipboardList, Clock, Copy, Dumbbell, Loader2, Monitor, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import CoachLayout from '@/components/coach/CoachLayout';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SEO } from '@/components/SEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PresentDialog } from '@/components/workouts/PresentDialog';
import { useAuth } from '@/contexts/LazyAuthContext';
import { canEditTemplate, FOCUS_LABELS, LEVEL_LABELS, useTemplateUsage, useWorkoutActions, useWorkoutTemplates, type WorkoutTemplate } from '@/hooks/useWorkouts';
import { formatClassDay } from '@/lib/studioTime';
import { countSteps, VISIBILITY_LABELS } from '@/lib/workoutProgram';

const TABS = ['mine', 'studio', 'others', 'archived'] as const;
type Tab = (typeof TABS)[number];
const EMPTY: Record<Tab, { title: string; hint: string }> = {
  mine: { title: 'You have not built a workout yet', hint: 'Start from the four-block class skeleton, or copy one from the studio library.' },
  studio: { title: 'Nothing is shared with the studio yet', hint: 'Set a published workout to “Studio shared” so every coach can present and copy it.' },
  others: { title: 'No other coach has a private workout', hint: 'Private workouts from other coaches appear here for admins only.' },
  archived: { title: 'Nothing is archived', hint: 'Archived workouts stay here. Past classes and assignments keep their version.' },
};

export default function CoachTemplates() {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find(value => value === params.get('tab')) ?? 'mine';
  const search = params.get('q') ?? '';
  const focus = params.get('focus') ?? 'all';
  const setParam = (key: string, value: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (!value || value === 'all' || (key === 'tab' && value === 'mine')) next.delete(key); else next.set(key, value);
    return next;
  }, { replace: true });

  const templates = useWorkoutTemplates();
  const usage = useTemplateUsage();
  const { duplicate, archive, remove } = useWorkoutActions();
  const [presentId, setPresentId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'archive' | 'delete'; template: WorkoutTemplate } | null>(null);

  const groups = useMemo(() => {
    const all = templates.data ?? [];
    const inLibrary = (item: WorkoutTemplate) => item.visibility !== 'private' && item.status === 'published';
    return {
      mine: all.filter(item => item.ownerId === user?.id && item.status !== 'archived'),
      studio: all.filter(inLibrary),
      others: all.filter(item => item.ownerId !== user?.id && item.status !== 'archived' && !inLibrary(item)),
      archived: all.filter(item => item.status === 'archived'),
    } satisfies Record<Tab, WorkoutTemplate[]>;
  }, [templates.data, user?.id]);

  const term = search.trim().toLowerCase();
  const shown = groups[tab].filter(item =>
    (focus === 'all' || item.focus === focus)
    && (!term || item.name.toLowerCase().includes(term) || (item.description ?? '').toLowerCase().includes(term) || (item.classType ?? '').toLowerCase().includes(term)));
  const visibleTabs = TABS.filter(value => value !== 'others' || isAdmin);
  const tabLabel: Record<Tab, string> = { mine: 'Mine', studio: 'Studio library', others: 'Other coaches', archived: 'Archived' };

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

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Tabs value={tab} onValueChange={value => setParam('tab', value)}>
              <TabsList className="h-auto flex-wrap justify-start">
                {visibleTabs.map(value => (
                  <TabsTrigger key={value} value={value} className="min-h-10">
                    {tabLabel[value]}{templates.data ? <span className="ml-1.5 text-xs text-muted-foreground">{groups[value].length}</span> : null}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <div className="flex gap-2">
              <div className="relative flex-1 lg:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input value={search} onChange={event => setParam('q', event.target.value)} placeholder="Search workouts" aria-label="Search workouts" className="h-11 bg-background pl-9" />
              </div>
              <Select value={focus} onValueChange={value => setParam('focus', value)}>
                <SelectTrigger className="h-11 w-40 bg-background" aria-label="Filter by focus"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any focus</SelectItem>
                  {Object.entries(FOCUS_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {templates.isLoading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading workouts" /></div>}
          {templates.isError && <p role="alert" className="text-destructive">Workouts could not be loaded. Check your connection and reload the page.</p>}

          {templates.data && shown.length === 0 && (
            <Card className="shadow-card">
              <CardContent className="py-12 text-center">
                <ClipboardList className="mx-auto mb-4 h-12 w-12 text-muted-foreground" aria-hidden />
                <p className="font-medium">{term || focus !== 'all' ? 'No workout matches your search' : EMPTY[tab].title}</p>
                <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{term || focus !== 'all' ? 'Clear the search or choose another focus.' : EMPTY[tab].hint}</p>
                {tab === 'mine' && !term && focus === 'all' && (
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <Button className="h-11" asChild><Link to="/coach/templates/builder"><Plus className="mr-2 h-4 w-4" />New workout</Link></Button>
                    {groups.studio.length > 0 && <Button variant="outline" className="h-11" onClick={() => setParam('tab', 'studio')}>Browse the studio library</Button>}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shown.map(item => {
              const editable = canEditTemplate(item, user?.id, isAdmin);
              const steps = countSteps(item.content);
              const used = usage.data?.get(item.id);
              const archived = item.status === 'archived';
              return (
                <li key={item.id}>
                  <Card className="flex h-full flex-col shadow-card transition-shadow hover:shadow-lg motion-reduce:transition-none">
                    <CardContent className="flex flex-1 flex-col gap-4 p-5">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={item.visibility === 'official' ? 'default' : item.visibility === 'shared' ? 'info' : 'outline'}>{VISIBILITY_LABELS[item.visibility].label}</Badge>
                          {item.status === 'draft' && <Badge variant="warning">Draft</Badge>}
                          {item.status === 'published' && item.unpublishedChanges && editable && <Badge variant="warning">Unpublished changes</Badge>}
                          {archived && <Badge variant="secondary">Archived</Badge>}
                        </div>
                        <h2 className="mt-2 text-lg font-semibold leading-snug">
                          <Link to={`/coach/templates/builder/${item.id}`} className="rounded hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{item.name}</Link>
                        </h2>
                        {item.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.description}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1"><Dumbbell className="h-4 w-4" aria-hidden />{steps} movement{steps === 1 ? '' : 's'}</span>
                        {item.minutes ? <span className="flex items-center gap-1"><Clock className="h-4 w-4" aria-hidden />about {item.minutes} min</span> : null}
                        {item.focus && <span>{FOCUS_LABELS[item.focus]}</span>}
                        {item.level && item.level !== 'all_levels' && <span>{LEVEL_LABELS[item.level]}</span>}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {[item.classType, item.ownerId !== user?.id && item.author ? `by ${item.author}` : null,
                          used ? `Presented ${used.count}× · last ${formatClassDay(used.last)}` : 'Not presented yet'].filter(Boolean).join(' · ')}
                      </p>
                      <div className="mt-auto flex flex-wrap gap-2 border-t pt-4">
                        {!archived && <Button size="sm" className="h-10" disabled={steps === 0} onClick={() => setPresentId(item.id)}><Monitor className="mr-1.5 h-4 w-4" />Present</Button>}
                        <Button size="sm" variant="outline" className="h-10" asChild>
                          <Link to={`/coach/templates/builder/${item.id}`}>{editable && !archived ? <><Pencil className="mr-1.5 h-4 w-4" />Edit</> : 'View'}</Link>
                        </Button>
                        <Button size="sm" variant="ghost" className="h-10" disabled={duplicate.isPending}
                          onClick={() => duplicate.mutate(item.id, { onSuccess: id => navigate(`/coach/templates/builder/${id}`) })}>
                          <Copy className="mr-1.5 h-4 w-4" />Copy
                        </Button>
                        {editable && (archived
                          ? <Button size="sm" variant="ghost" className="h-10" disabled={archive.isPending} onClick={() => archive.mutate({ id: item.id, archived: false })}><ArchiveRestore className="mr-1.5 h-4 w-4" />Restore</Button>
                          : item.currentVersionId
                            ? <Button size="sm" variant="ghost" className="h-10" onClick={() => setConfirm({ kind: 'archive', template: item })}><Archive className="mr-1.5 h-4 w-4" />Archive</Button>
                            : <Button size="sm" variant="ghost" className="h-10 text-destructive hover:text-destructive" onClick={() => setConfirm({ kind: 'delete', template: item })}><Trash2 className="mr-1.5 h-4 w-4" />Delete</Button>)}
                      </div>
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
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
