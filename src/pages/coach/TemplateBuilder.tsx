import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MotionConfig, Reorder } from 'framer-motion';
import { Archive, ArrowDown, ArrowLeft, ArrowUp, Check, CloudOff, Copy, Eye, Loader2, Monitor, Plus, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SEO } from '@/components/SEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { MovementPicker } from '@/components/workouts/MovementPicker';
import { PresentDialog } from '@/components/workouts/PresentDialog';
import { SessionOutline } from '@/components/workouts/SessionOutline';
import { StepEditor } from '@/components/workouts/StepEditor';
import { AiWorkoutDrafter } from '@/components/workouts/AiWorkoutDrafter';
import { useAuth } from '@/contexts/LazyAuthContext';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { canEditTemplate, FOCUS_LABELS, LEVEL_LABELS, TEMPLATE_COLUMNS, toTemplate, useMovements, useWorkoutActions, type Difficulty, type FocusArea, type WorkoutTemplate } from '@/hooks/useWorkouts';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { cn } from '@/lib/utils';
import {
  BLOCK_PRESETS, defaultSkeleton, studioWarmupBlock, LIMITS, newId, stepFromMovement, validateProgram, VISIBILITY_LABELS,
  type BlockKind, type Movement, type ProgramBlock, type ProgramContent, type ProgramStep, type Visibility,
} from '@/lib/workoutProgram';
import { estimateSeconds } from '@/lib/workoutTimeline';

interface Draft {
  name: string; description: string; focus: FocusArea; level: Difficulty; classType: string; coachNotes: string; visibility: Visibility; content: ProgramContent;
}
type SaveState = 'saved' | 'dirty' | 'saving' | 'local';
const ANY_CLASS = 'any';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const toDraft = (template: WorkoutTemplate): Draft => ({
  name: template.name, description: template.description ?? '', focus: template.focus ?? 'strength', level: template.level ?? 'all_levels',
  classType: template.classType ?? '', coachNotes: template.coachNotes ?? '', visibility: template.visibility, content: template.content,
});

// A copy of unsaved edits is kept on this device so a dropped connection or a closed tab never loses work.
const localKey = (id: string) => `drake-workout-draft:${id}`;
const writeLocal = (id: string, draft: Draft) => { try { localStorage.setItem(localKey(id), JSON.stringify({ savedAt: Date.now(), draft })); } catch { /* storage full or blocked */ } };
const clearLocal = (id: string) => { try { localStorage.removeItem(localKey(id)); } catch { /* nothing to clear */ } };
const readLocal = (id: string): { savedAt: number; draft: Draft } | null => {
  try {
    const stored = JSON.parse(localStorage.getItem(localKey(id)) ?? 'null');
    return stored && typeof stored.savedAt === 'number' && Array.isArray(stored.draft?.content?.blocks) ? stored : null;
  } catch { return null; }
};

const move = <T,>(items: T[], index: number, direction: -1 | 1): T[] => {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};

// One draft per visit: if the page mounts twice while sign-in settles, both mounts share the same request.
let pendingDraft: Promise<string> | null = null;
function createDraftOnce(userId: string): Promise<string> {
  pendingDraft ??= (async () => {
    const { data, error } = await supabase.from('workout_templates')
      .insert({ name: 'Untitled workout', coach_id: userId, content: defaultSkeleton() as unknown as Json })
      .select('id').single();
    if (error) throw error;
    return data.id;
  })().then(
    id => { window.setTimeout(() => { pendingDraft = null; }, 5000); return id; },
    error => { pendingDraft = null; throw error; },
  );
  return pendingDraft;
}

/** New workouts start as a private draft with the four-block class skeleton, then open in the editor. */
function CreateDraft() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);
  const create = useMutation({
    mutationFn: () => createDraftOnce(user!.id),
    onSuccess: id => navigate(`/coach/templates/builder/${id}`, { replace: true }),
  });
  useEffect(() => {
    if (!user?.id || started.current) return;
    started.current = true;
    create.mutate();
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      {create.isError ? (
        <>
          <p role="alert" className="text-destructive">A new workout could not be created: {(create.error as Error).message}</p>
          <div className="flex gap-2">
            <Button variant="outline" asChild><Link to="/coach/templates">Back to workouts</Link></Button>
            <Button onClick={() => create.mutate()}>Try again</Button>
          </div>
        </>
      ) : <Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Creating your workout" />}
    </div>
  );
}

function SaveBadge({ state }: { state: SaveState }) {
  const view = {
    saved: { icon: <Check className="h-4 w-4" aria-hidden />, text: 'Saved', tone: 'text-success' },
    dirty: { icon: <Loader2 className="h-4 w-4" aria-hidden />, text: 'Unsaved changes', tone: 'text-muted-foreground' },
    saving: { icon: <Loader2 className="h-4 w-4 animate-spin" aria-hidden />, text: 'Saving', tone: 'text-muted-foreground' },
    local: { icon: <CloudOff className="h-4 w-4" aria-hidden />, text: 'Offline: saved on this device', tone: 'text-warning' },
  }[state];
  return <p role="status" aria-live="polite" className={cn('inline-flex items-center gap-1.5 text-sm font-medium', view.tone)}>{view.icon}{view.text}</p>;
}

function Editor({ id }: { id: string }) {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const online = useOnlineStatus();
  const { duplicate, archive } = useWorkoutActions();

  const template = useQuery({
    queryKey: ['workout-template', id],
    refetchOnWindowFocus: false,
    queryFn: async () => {
      if (!UUID.test(id)) return null;
      const { data, error } = await supabase.from('workout_templates').select(TEMPLATE_COLUMNS).eq('id', id).maybeSingle();
      if (error) throw error;
      return data ? toTemplate(data) : null;
    },
  });
  const classTypes = useQuery({
    queryKey: ['class-type-names'],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('class_types').select('name').eq('is_active', true).order('sort_order');
      if (error) throw error;
      return (data ?? []).map(row => row.name);
    },
  });

  const movements = useMovements();
  const editable = template.data ? canEditTemplate(template.data, user?.id, isAdmin) && template.data.status !== 'archived' : false;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [touched, setTouched] = useState(false);
  const [showIssues, setShowIssues] = useState(false);
  const [openStep, setOpenStep] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ blockId: string; swapStepId?: string; matrixStepId?: string } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [preparingPresent, setPreparingPresent] = useState(false);
  const presentPending = useRef(false);
  const [removeBlock, setRemoveBlock] = useState<ProgramBlock | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const edits = useRef(0);
  // Movements added in this visit: their starting dose is shown as Suggested until the coach changes or keeps it.
  const freshSteps = useRef(new Set<string>());
  const draftRef = useRef(draft); draftRef.current = draft;
  const stateRef = useRef(saveState); stateRef.current = saveState;

  // Load once. Edits kept on this device that are newer than the saved copy win, then sync.
  useEffect(() => {
    if (!template.data || draft) return;
    const local = readLocal(id);
    if (editable && local && local.savedAt > Date.parse(template.data.updatedAt)) {
      setDraft(local.draft); setSaveState('dirty'); setTouched(true);
      toast.info('Restored edits that were saved on this device.');
    } else {
      clearLocal(id);
      setDraft(toDraft(template.data));
    }
  }, [template.data, draft, editable, id]);

  const save = useCallback(async (): Promise<boolean> => {
    const snapshot = draftRef.current;
    if (!snapshot) return false;
    const at = edits.current;
    writeLocal(id, snapshot);
    if (!navigator.onLine) { setSaveState('local'); return false; }
    setSaveState('saving');
    const { data, error } = await supabase.from('workout_templates').update({
      name: snapshot.name.trim() || 'Untitled workout', description: snapshot.description.trim() || null,
      focus_area: snapshot.focus, difficulty_level: snapshot.level, class_type: snapshot.classType || null,
      coach_notes: snapshot.coachNotes.trim() || null, visibility: snapshot.visibility,
      content: snapshot.content as unknown as Json, estimated_duration_minutes: Math.max(1, Math.round(estimateSeconds(snapshot.content) / 60)),
    }).eq('id', id).select('id');
    if (error || !data?.length) {
      if (stateRef.current !== 'local' && navigator.onLine) toast.error(error ? `Could not save: ${error.message}` : 'This workout can no longer be edited from this account. Your edits are kept on this device.');
      setSaveState('local');
      return false;
    }
    if (edits.current === at) { clearLocal(id); setSaveState('saved'); } else setSaveState('dirty');
    void queryClient.invalidateQueries({ queryKey: ['workout-templates'] });
    return true;
  }, [id, queryClient]);

  useEffect(() => {
    if (saveState !== 'dirty' || !draft) return;
    writeLocal(id, draft);
    const timer = window.setTimeout(() => void save(), 1200);
    return () => window.clearTimeout(timer);
  }, [saveState, draft, id, save]);
  useEffect(() => { if (online && stateRef.current === 'local') void save(); }, [online, save]);
  useEffect(() => () => { if (stateRef.current === 'dirty') void save(); }, [save]);

  const change = useCallback((patch: Partial<Draft>) => {
    edits.current += 1;
    setDraft(current => current && { ...current, ...patch });
    setSaveState('dirty'); setTouched(true);
  }, []);
  const changeBlocks = useCallback((update: (blocks: ProgramBlock[]) => ProgramBlock[]) => {
    edits.current += 1;
    setDraft(current => current && { ...current, content: { blocks: update(current.content.blocks) } });
    setSaveState('dirty'); setTouched(true);
  }, []);
  const changeBlock = (blockId: string, update: (block: ProgramBlock) => ProgramBlock) => changeBlocks(blocks => blocks.map(block => (block.id === blockId ? update(block) : block)));
  const changeStep = (blockId: string, stepId: string, patch: Partial<ProgramStep>) =>
    changeBlock(blockId, block => ({ ...block, steps: block.steps.map(step => (step.id === stepId ? { ...step, ...patch } : step)) }));

  const addBlock = (kind: BlockKind, title: string) => changeBlocks(blocks => [...blocks, { id: newId(), kind, title, steps: [] }]);
  const pick = (movement: Movement | null, customName?: string) => {
    if (!picker) return;
    if (picker.matrixStepId) { if (customName) pickMany([{ name: customName } as Movement]); return; }
    if (picker.swapStepId) {
      changeStep(picker.blockId, picker.swapStepId, movement
        ? { exerciseId: movement.id, name: movement.name, cues: movement.cues.slice(0, 3), regression: movement.regression, videoId: movement.video_id }
        : { exerciseId: null, name: customName ?? '', videoId: null });
    } else {
      const step = stepFromMovement(movement, customName);
      freshSteps.current.add(step.id);
      changeBlock(picker.blockId, block => ({ ...block, steps: [...block.steps, step] }));
      setOpenStep(step.id);
    }
  };
  /** Several library movements at once: new steps in a block, or named rows in a multi-movement round card. */
  const pickMany = (movements: Movement[]) => {
    if (!picker || movements.length === 0) return;
    const { blockId, matrixStepId } = picker;
    if (matrixStepId) {
      changeBlock(blockId, block => ({ ...block, steps: block.steps.map(step => {
        if (step.id !== matrixStepId) return step;
        const rows = (step.roundMatrix ?? []).filter(row => row.name.trim() || row.reps.length > 0);
        return { ...step, roundMatrix: [...rows, ...movements.map(movement => ({ name: movement.name.slice(0, LIMITS.matrixName), reps: [] }))].slice(0, LIMITS.matrixRows) };
      }) }));
      return;
    }
    const steps = movements.map(movement => stepFromMovement(movement));
    steps.forEach(step => freshSteps.current.add(step.id));
    changeBlock(blockId, block => ({ ...block, steps: [...block.steps, ...steps].slice(0, LIMITS.stepsPerBlock) }));
    setOpenStep(steps.length === 1 ? steps[0].id : null);
  };
  const pickerBlock = picker && draft?.content.blocks.find(block => block.id === picker.blockId);
  const pickerRoom = !pickerBlock ? 0 : picker?.matrixStepId
    ? LIMITS.matrixRows - (pickerBlock.steps.find(step => step.id === picker.matrixStepId)?.roundMatrix ?? []).filter(row => row.name.trim() || row.reps.length > 0).length
    : LIMITS.stepsPerBlock - pickerBlock.steps.length;
  const togglePacing = (stepId: string) => {
    const block = draft?.content.blocks.find(item => item.steps.some(step => step.id === stepId));
    const step = block?.steps.find(item => item.id === stepId);
    if (block && step?.mode === 'ladder') changeStep(block.id, stepId, { capSeconds: step.capSeconds ? null : 600 });
  };

  const issues = useMemo(() => (draft ? validateProgram(draft.content) : []), [draft]);
  const issuesByStep = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const issue of issues) if (issue.stepId) map.set(issue.stepId, [...(map.get(issue.stepId) ?? []), issue.message]);
    return map;
  }, [issues]);

  const ensureSaved = async () => (stateRef.current === 'saved' ? true : save());
  const refreshMeta = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['workout-template', id] }),
    queryClient.refetchQueries({ queryKey: ['workout-templates'] }),
  ]);
  const publish = useMutation({
    mutationFn: async () => {
      if (!(await ensureSaved())) throw new Error('Your latest edits are not saved yet. Check your connection and try again.');
      const { error } = await supabase.rpc('publish_workout_template', { _template_id: id });
      if (error) throw error;
    },
    onSuccess: async () => { setTouched(false); await refreshMeta(); toast.success('Published. This is now the version coaches present and assign.'); },
    onError: (error: Error) => toast.error(error.message),
  });
  const blocked = () => {
    setShowIssues(true);
    if (issues.length === 0) return false;
    toast.error(`${issues.length} thing${issues.length === 1 ? '' : 's'} to finish first. They are marked below.`);
    return true;
  };
  const present = async () => {
    if (presentPending.current) return;
    presentPending.current = true; setPreparingPresent(true);
    try {
    if (editable) {
      if (blocked()) return;
      if (!(await ensureSaved())) { toast.error('Your latest edits are not saved yet. Check your connection and try again.'); return; }
      await refreshMeta();
    }
    setPresenting(true);
    } catch { toast.error("Could not prepare this workout. Please try again."); }
    finally { presentPending.current = false; setPreparingPresent(false); }
  };

  if (template.isLoading || (template.data && !draft)) {
    return <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading workout" /></div>;
  }
  if (!template.data || !draft) {
    return (
      <div className="py-16 text-center">
        <p className="font-medium">{template.isError ? 'This workout could not be loaded.' : 'This workout does not exist, or it is private to another coach.'}</p>
        <Button className="mt-4" variant="outline" asChild><Link to="/coach/templates">Back to workouts</Link></Button>
      </div>
    );
  }

  const meta = template.data;
  const needsPublish = meta.status !== 'published' || meta.unpublishedChanges || touched;
  const statusBadges = (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge variant={draft.visibility === 'official' ? 'default' : draft.visibility === 'shared' ? 'info' : 'outline'}>{VISIBILITY_LABELS[draft.visibility].label}</Badge>
      {meta.status === 'archived' ? <Badge variant="secondary">Archived</Badge>
        : meta.status === 'draft' ? <Badge variant="warning">Draft</Badge>
        : needsPublish && editable ? <Badge variant="warning">Unpublished changes</Badge> : <Badge variant="success">Published</Badge>}
      {meta.ownerId !== user?.id && meta.author && <span className="text-sm text-muted-foreground">by {meta.author}</span>}
    </div>
  );
  const copyButton = (
    <Button loading={duplicate.isPending} loadingText="Copying…" variant="outline" className="h-11" disabled={duplicate.isPending} onClick={() => duplicate.mutate(id, { onSuccess: newId => navigate(`/coach/templates/builder/${newId}`) })}>
      <Copy className="mr-2 h-4 w-4" />{editable ? 'Duplicate' : 'Copy to my workouts'}
    </Button>
  );

  return (
    <>
      <SEO title={`${draft.name || 'Workout'} · Workouts`} description="Build a reusable class workout." />
      <>
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="ghost" className="-ml-3 h-11" asChild><Link to="/coach/templates"><ArrowLeft className="mr-2 h-4 w-4" />Workouts</Link></Button>
            {editable && <SaveBadge state={saveState} />}
          </div>

          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1 space-y-2">
              {editable ? (
                <>
                  <Label htmlFor="workout-name" className="sr-only">Workout name</Label>
                  <Input id="workout-name" value={draft.name} onChange={event => change({ name: event.target.value })} maxLength={120} placeholder="Name this workout"
                    // A new draft is saved as "Untitled workout": select it so the first keystroke replaces it.
                    onFocus={event => { if (draft.name.trim() === 'Untitled workout') event.currentTarget.select(); }}
                    className="h-14 bg-background font-hero text-2xl uppercase md:text-3xl" />
                </>
              ) : <h1 className="font-hero text-3xl uppercase md:text-4xl">{draft.name}</h1>}
              {statusBadges}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="h-11 lg:hidden" onClick={() => setPreviewOpen(true)}><Eye className="mr-2 h-4 w-4" />Preview</Button>
              {editable && (
                <Button loading={publish.isPending} loadingText="Publishing…" variant="outline" className="h-11" disabled={!needsPublish || publish.isPending} onClick={() => { if (!blocked()) publish.mutate(); }}>
                  <Upload className="mr-2 h-4 w-4" />Publish
                </Button>
              )}
              {meta.status !== 'archived' && <Button className="h-11" loading={preparingPresent} loadingText="Preparing…" onClick={() => void present()}><Monitor className="mr-2 h-4 w-4" />Present</Button>}
              {!editable && copyButton}
            </div>
          </div>

          {!editable && (
            <p className="rounded-xl border bg-background p-4 text-sm text-muted-foreground">
              {meta.status === 'archived' ? 'This workout is archived. Restore it from the Archived tab to edit or present it.'
                : 'You can present this workout as it is. To change it, copy it to your own workouts; the original stays untouched.'}
            </p>
          )}

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="min-w-0 space-y-5">
              {editable ? (
                <>
                  <AiWorkoutDrafter
                    existing={draft.content}
                    studioMovements={(movements.data ?? []).map(movement => movement.name)}
                    onApply={(next, mode) => {
                      const needsName = !draft.name.trim() || draft.name.trim() === 'Untitled workout';
                      change({
                        content: next.content,
                        ...(mode === 'replace' && next.name && needsName ? { name: next.name } : {}),
                        ...(mode === 'replace' && next.description && !draft.description.trim() ? { description: next.description } : {}),
                      });
                    }}
                  />
                  <Card className="shadow-card">
                    <CardContent className="grid gap-4 p-5 sm:grid-cols-2">
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="workout-description">Short description</Label>
                        <Textarea id="workout-description" value={draft.description} onChange={event => change({ description: event.target.value })} maxLength={600} rows={2} aria-describedby="workout-description-hint" />
                        <p id="workout-description-hint" className="text-xs text-muted-foreground">What this session trains and who it suits.</p>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="workout-class">Class type</Label>
                        <Select value={draft.classType || ANY_CLASS} onValueChange={value => change({ classType: value === ANY_CLASS ? '' : value })}>
                          <SelectTrigger id="workout-class" className="h-11"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value={ANY_CLASS}>Any class</SelectItem>
                            {[...new Set([...(classTypes.data ?? []), ...(draft.classType ? [draft.classType] : [])])].map(name => <SelectItem key={name} value={name}>{name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="workout-visibility">Who can use it</Label>
                        <Select value={draft.visibility} onValueChange={value => change({ visibility: value as Visibility })}>
                          <SelectTrigger id="workout-visibility" className="h-11"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {(Object.keys(VISIBILITY_LABELS) as Visibility[]).filter(value => value !== 'official' || isAdmin).map(value => <SelectItem key={value} value={value}>{VISIBILITY_LABELS[value].label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">{VISIBILITY_LABELS[draft.visibility].hint}</p>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="workout-focus">Focus</Label>
                        <Select value={draft.focus} onValueChange={value => change({ focus: value as FocusArea })}>
                          <SelectTrigger id="workout-focus" className="h-11"><SelectValue /></SelectTrigger>
                          <SelectContent>{Object.entries(FOCUS_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="workout-level">Level</Label>
                        <Select value={draft.level} onValueChange={value => change({ level: value as Difficulty })}>
                          <SelectTrigger id="workout-level" className="h-11"><SelectValue /></SelectTrigger>
                          <SelectContent>{Object.entries(LEVEL_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="workout-notes">Coach notes</Label>
                        <Textarea id="workout-notes" value={draft.coachNotes} onChange={event => change({ coachNotes: event.target.value })} maxLength={2000} rows={2} aria-describedby="workout-notes-hint" />
                        <p id="workout-notes-hint" className="text-xs text-muted-foreground">Set-up, bell sizes to lay out, what to watch for. Private to you and admins. Never shown on the studio screen, to members, or in copies made by other coaches.</p>
                      </div>
                    </CardContent>
                  </Card>

                  {showIssues && issues.some(issue => !issue.stepId) && (
                    <ul role="alert" className="space-y-1 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
                      {issues.filter(issue => !issue.stepId).map(issue => <li key={issue.message}>{issue.message}</li>)}
                    </ul>
                  )}

                  {draft.content.blocks.map((block, blockIndex) => (
                    <Card key={block.id} className="shadow-card">
                      <CardContent className="space-y-3 p-4 sm:p-5">
                        <div className="flex items-center gap-1">
                          <span className="font-hero text-lg text-muted-foreground" aria-hidden>{blockIndex + 1}</span>
                          <Label htmlFor={`block-${block.id}`} className="sr-only">Block {blockIndex + 1} title</Label>
                          <Input id={`block-${block.id}`} value={block.title} onChange={event => changeBlock(block.id, current => ({ ...current, title: event.target.value }))}
                            maxLength={LIMITS.blockTitle} placeholder="Block title" className="h-11 min-w-0 flex-1 border-transparent bg-transparent font-hero text-lg uppercase hover:border-input focus-visible:border-input" />
                          <Button variant="ghost" size="icon" className="h-11 w-9 shrink-0" disabled={blockIndex === 0} onClick={() => changeBlocks(blocks => move(blocks, blockIndex, -1))} aria-label={`Move block ${block.title || blockIndex + 1} up`}><ArrowUp className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" className="h-11 w-9 shrink-0" disabled={blockIndex === draft.content.blocks.length - 1} onClick={() => changeBlocks(blocks => move(blocks, blockIndex, 1))} aria-label={`Move block ${block.title || blockIndex + 1} down`}><ArrowDown className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" className="h-11 w-9 shrink-0" disabled={draft.content.blocks.length >= LIMITS.blocks}
                            onClick={() => changeBlocks(blocks => [...blocks.slice(0, blockIndex + 1), { ...block, id: newId(), title: `${block.title} (copy)`.slice(0, LIMITS.blockTitle), steps: block.steps.map(step => ({ ...step, id: newId() })) }, ...blocks.slice(blockIndex + 1)])}
                            aria-label={`Duplicate block ${block.title || blockIndex + 1}`}><Copy className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" className="h-11 w-9 shrink-0 text-destructive hover:text-destructive"
                            onClick={() => (block.steps.length ? setRemoveBlock(block) : changeBlocks(blocks => blocks.filter(other => other.id !== block.id)))}
                            aria-label={`Remove block ${block.title || blockIndex + 1}`}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                        {BLOCK_PRESETS.find(preset => preset.kind === block.kind) && block.steps.length === 0 && (
                          <p className="text-sm text-muted-foreground">{BLOCK_PRESETS.find(preset => preset.kind === block.kind)!.hint}</p>
                        )}
                        {showIssues && block.steps.length === 0 && <p role="alert" className="text-sm text-destructive">Add a movement, or remove this block, before publishing.</p>}

                        <MotionConfig reducedMotion="user">
                        <Reorder.Group axis="y" as="ul" values={block.steps} onReorder={steps => changeBlock(block.id, current => ({ ...current, steps }))} className="space-y-2">
                          {block.steps.map((step, stepIndex) => (
                            <StepEditor key={step.id} step={step} fresh={freshSteps.current.has(step.id)} open={openStep === step.id} issues={showIssues ? issuesByStep.get(step.id) ?? [] : []}
                              canMoveUp={stepIndex > 0} canMoveDown={stepIndex < block.steps.length - 1}
                              onToggle={() => setOpenStep(openStep === step.id ? null : step.id)}
                              onChange={patch => changeStep(block.id, step.id, patch)}
                              onMove={direction => changeBlock(block.id, current => ({ ...current, steps: move(current.steps, stepIndex, direction) }))}
                              onDuplicate={() => changeBlock(block.id, current => ({ ...current, steps: [...current.steps.slice(0, stepIndex + 1), { ...step, id: newId() }, ...current.steps.slice(stepIndex + 1)] }))}
                              onRemove={() => changeBlock(block.id, current => ({ ...current, steps: current.steps.filter(other => other.id !== step.id) }))}
                              onSwap={() => setPicker({ blockId: block.id, swapStepId: step.id })}
                              onPickRows={() => setPicker({ blockId: block.id, matrixStepId: step.id })} />
                          ))}
                        </Reorder.Group>
                        </MotionConfig>
                        <Button variant="outline" className="h-11 w-full border-dashed" disabled={block.steps.length >= LIMITS.stepsPerBlock} onClick={() => setPicker({ blockId: block.id })}>
                          <Plus className="mr-2 h-4 w-4" />Add movement
                        </Button>
                      </CardContent>
                    </Card>
                  ))}

                  <div className="rounded-xl border border-dashed bg-background/60 p-4">
                    <p className="text-sm font-medium">Add a block</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button size="sm" className="h-10" disabled={draft.content.blocks.length >= LIMITS.blocks} onClick={() => changeBlocks(blocks => [studioWarmupBlock(), ...blocks])}>
                        <Plus className="mr-1.5 h-4 w-4" />Studio warm-up
                      </Button>
                      {BLOCK_PRESETS.map(preset => (
                        <Button key={preset.kind} variant="outline" size="sm" className="h-10" disabled={draft.content.blocks.length >= LIMITS.blocks} onClick={() => addBlock(preset.kind, preset.title)}>
                          <Plus className="mr-1.5 h-4 w-4" />{preset.title}
                        </Button>
                      ))}
                      <Button variant="outline" size="sm" className="h-10" disabled={draft.content.blocks.length >= LIMITS.blocks} onClick={() => addBlock('custom', 'New block')}><Plus className="mr-1.5 h-4 w-4" />Blank block</Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 border-t pt-5">
                    {copyButton}
                    {meta.currentVersionId && <Button variant="ghost" className="h-11" onClick={() => setConfirmArchive(true)}><Archive className="mr-2 h-4 w-4" />Archive</Button>}
                  </div>
                </>
              ) : (
                <Card className="shadow-card">
                  <CardContent className="space-y-4 p-5">
                    {draft.description && <p className="text-muted-foreground">{draft.description}</p>}
                    <SessionOutline content={draft.content} onTogglePacing={editable ? togglePacing : undefined} />
                  </CardContent>
                </Card>
              )}
            </div>

            {editable && (
              <aside className="hidden lg:block" aria-label="Session preview">
                <Card className="sticky top-6 max-h-[calc(100dvh-3rem)] overflow-y-auto shadow-card">
                  <CardContent className="space-y-4 p-5">
                    <h2 className="font-hero text-lg uppercase">Session preview</h2>
                    <SessionOutline content={draft.content} activeStepId={openStep} onTogglePacing={editable ? togglePacing : undefined} />
                    {issues.length > 0 && <p className="border-t pt-3 text-sm text-muted-foreground">{issues.length} thing{issues.length === 1 ? '' : 's'} to finish before this can be published or presented.</p>}
                  </CardContent>
                </Card>
              </aside>
            )}
          </div>
        </div>

        <MovementPicker open={Boolean(picker)} onOpenChange={open => { if (!open) setPicker(null); }} onPick={pick} onPickMany={picker && !picker.swapStepId ? pickMany : undefined} maxSelect={Math.max(0, pickerRoom)}
          title={picker?.swapStepId ? 'Change the movement' : picker?.matrixStepId ? 'Pick movements for the rounds' : 'Add movements'} />
        <PresentDialog open={presenting} onOpenChange={setPresenting} templateId={id} />
        <Drawer open={previewOpen} onOpenChange={setPreviewOpen}>
          <DrawerContent className="max-h-[88dvh] text-foreground">
            <DrawerHeader className="text-left">
              <DrawerTitle>Session preview</DrawerTitle>
              <DrawerDescription>The order, doses and timing the studio screen will follow.</DrawerDescription>
            </DrawerHeader>
            <div className="overflow-y-auto px-4 pb-8"><SessionOutline content={draft.content} onTogglePacing={editable ? togglePacing : undefined} /></div>
          </DrawerContent>
        </Drawer>
        <ConfirmDialog open={Boolean(removeBlock)} onOpenChange={open => { if (!open) setRemoveBlock(null); }} destructive
          title="Remove this block?" confirmLabel="Remove block"
          description={removeBlock ? `“${removeBlock.title || 'Untitled block'}” and its ${removeBlock.steps.length} movement${removeBlock.steps.length === 1 ? '' : 's'} are removed from this draft.` : ''}
          onConfirm={() => { changeBlocks(blocks => blocks.filter(block => block.id !== removeBlock?.id)); setRemoveBlock(null); }} />
        <ConfirmDialog open={confirmArchive} onOpenChange={setConfirmArchive} busy={archive.isPending}
          title="Archive this workout?" confirmLabel="Archive"
          description="It leaves the lists and can no longer be presented or assigned. Past classes and member assignments keep the version they used. You can restore it any time."
          onConfirm={() => archive.mutate({ id, archived: true }, { onSuccess: () => navigate('/coach/templates?tab=archived') })} />
      </>
    </>
  );
}

export default function TemplateBuilder() {
  const { id } = useParams<{ id: string }>();
  return id ? <Editor key={id} id={id} /> : <CreateDraft />;
}
