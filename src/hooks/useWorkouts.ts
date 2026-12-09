import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { parseProgram, type Movement, type MovementFamily, type ProgramContent, type TemplateStatus, type Visibility } from '@/lib/workoutProgram';

export type FocusArea = Database['public']['Enums']['focus_area'];
export type Difficulty = Database['public']['Enums']['difficulty_level'];

export const FOCUS_LABELS: Record<FocusArea, string> = { strength: 'Strength', mobility: 'Mobility', cardio: 'Conditioning', hybrid: 'Hybrid' };
export const LEVEL_LABELS: Record<Difficulty, string> = { all_levels: 'All levels', beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };

export interface WorkoutTemplate {
  id: string;
  name: string;
  description: string | null;
  ownerId: string | null;
  author: string | null;
  focus: FocusArea | null;
  level: Difficulty | null;
  minutes: number | null;
  classType: string | null;
  coachNotes: string | null;
  content: ProgramContent;
  visibility: Visibility;
  status: TemplateStatus;
  duplicatedFrom: string | null;
  currentVersionId: string | null;
  unpublishedChanges: boolean;
  updatedAt: string;
}

export const TEMPLATE_COLUMNS =
  'id,name,description,coach_id,focus_area,difficulty_level,estimated_duration_minutes,class_type,coach_notes,content,visibility,status,duplicated_from,current_version_id,draft_dirty,updated_at,author:profiles(first_name,last_name)';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- one mapping point for the joined row
export function toTemplate(row: any): WorkoutTemplate {
  const author = [row.author?.first_name, row.author?.last_name].filter(Boolean).join(' ');
  return {
    id: row.id, name: row.name, description: row.description, ownerId: row.coach_id, author: author || null,
    focus: row.focus_area, level: row.difficulty_level, minutes: row.estimated_duration_minutes, classType: row.class_type,
    coachNotes: row.coach_notes, content: parseProgram(row.content), visibility: row.visibility, status: row.status,
    duplicatedFrom: row.duplicated_from, currentVersionId: row.current_version_id, unpublishedChanges: row.draft_dirty, updatedAt: row.updated_at,
  };
}

/** Authors edit their own workouts; official ones and everyone else's are admin-only. The database enforces the same rule. */
export const canEditTemplate = (template: Pick<WorkoutTemplate, 'ownerId' | 'visibility'>, userId: string | undefined, isAdmin: boolean) =>
  isAdmin || (Boolean(userId) && template.ownerId === userId && template.visibility !== 'official');

export function useMovements() {
  return useQuery({
    queryKey: ['movements'],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Movement[]> => {
      const { data, error } = await supabase
        .from('exercises')
        .select('id,name,family,cues,regression,progression,is_unilateral,equipment,contraindications,video_id')
        .eq('is_active', true)
        .order('sort_order')
        .order('name');
      if (error) throw error;
      return (data ?? []).map(row => ({ ...row, family: row.family as MovementFamily, cues: row.cues ?? [], equipment: row.equipment ?? [] }));
    },
  });
}

export function useWorkoutTemplates() {
  return useQuery({
    queryKey: ['workout-templates'],
    queryFn: async (): Promise<WorkoutTemplate[]> => {
      const { data, error } = await supabase.from('workout_templates').select(TEMPLATE_COLUMNS).order('updated_at', { ascending: false }).limit(300);
      if (error) throw error;
      return (data ?? []).map(toTemplate);
    },
  });
}

/** How often, and when last, each workout was put on the studio screen (sessions this account can see). */
export function useTemplateUsage() {
  return useQuery({
    queryKey: ['workout-usage'],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('display_sessions').select('template_id,created_at').order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      const usage = new Map<string, { count: number; last: string }>();
      for (const row of data ?? []) {
        const entry = usage.get(row.template_id);
        if (entry) entry.count += 1; else usage.set(row.template_id, { count: 1, last: row.created_at });
      }
      return usage;
    },
  });
}

export function useWorkoutActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['workout-templates'] });
  const onError = (error: Error) => toast.error(error.message);

  const duplicate = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc('duplicate_workout_template', { _template_id: id });
      if (error) throw error;
      return data;
    },
    onSuccess: () => { toast.success('Copied to your workouts as a private draft.'); void refresh(); },
    onError,
  });
  const archive = useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const { error } = await supabase.rpc('set_workout_template_archived', { _template_id: id, _archived: archived });
      if (error) throw error;
      return archived;
    },
    onSuccess: archived => { toast.success(archived ? 'Archived. Past classes and assignments keep their version.' : 'Restored.'); void refresh(); },
    onError,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('workout_templates').delete().eq('id', id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Only a draft that was never published can be deleted. Archive it instead.');
    },
    onSuccess: () => { toast.success('Draft deleted.'); void refresh(); },
    onError,
  });
  return { duplicate, archive, remove };
}

const NO_FAVORITES = new Set<string>();

/** Workouts this coach starred. Each account has its own list. */
export function useFavoriteWorkouts() {
  const queryClient = useQueryClient();
  const key = ['workout-favorites'];
  const favorites = useQuery({
    queryKey: key,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('workout_favorites').select('template_id');
      if (error) throw error;
      return new Set((data ?? []).map(row => row.template_id));
    },
  });
  const toggle = useMutation({
    mutationFn: async ({ id, on }: { id: string; on: boolean }) => {
      const { error } = on
        ? await supabase.from('workout_favorites').upsert({ template_id: id }, { onConflict: 'user_id,template_id', ignoreDuplicates: true })
        : await supabase.from('workout_favorites').delete().eq('template_id', id);
      if (error) throw error;
    },
    onMutate: async ({ id, on }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Set<string>>(key);
      const next = new Set(previous);
      if (on) next.add(id); else next.delete(id);
      queryClient.setQueryData(key, next);
      return { previous };
    },
    onError: (_error, _change, context) => {
      queryClient.setQueryData(key, context?.previous);
      toast.error('Your favourites could not be updated. Check your connection and try again.');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  return { ids: favorites.data ?? NO_FAVORITES, toggle: (id: string, on: boolean) => toggle.mutate({ id, on }) };
}

export type SessionFeel = 'easy' | 'right' | 'hard';
export const FEEL_LABELS: Record<SessionFeel, string> = { easy: 'Too easy', right: 'About right', hard: 'Too hard' };

export interface SessionRecord {
  id: string; title: string; templateId: string; status: string;
  createdAt: string; startedAt: string | null; endedAt: string | null;
  className: string | null; classStart: string | null;
  feel: SessionFeel | null; note: string | null;
}

/** The latest studio-screen sessions this account ran or may control, with the coach's post-class note. */
export function useSessionHistory(enabled = true) {
  return useQuery({
    queryKey: ['display-history'],
    enabled,
    staleTime: 30_000,
    queryFn: async (): Promise<SessionRecord[]> => {
      const { data, error } = await supabase
        .from('display_sessions')
        .select('id,title,template_id,status,created_at,started_at,ended_at,schedule:class_schedules(start_time,classes(class_types(name))),log:display_session_logs(feel,note)')
        .order('created_at', { ascending: false })
        .limit(60);
      if (error) throw error;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- joined row
      return (data ?? []).map((row: any) => {
        const log = Array.isArray(row.log) ? row.log[0] : row.log;
        return {
          id: row.id, title: row.title, templateId: row.template_id, status: row.status,
          createdAt: row.created_at, startedAt: row.started_at, endedAt: row.ended_at,
          className: row.schedule?.classes?.class_types?.name ?? null, classStart: row.schedule?.start_time ?? null,
          feel: log?.feel ?? null, note: log?.note ?? null,
        };
      });
    },
  });
}

export function useSaveSessionLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ sessionId, feel, note }: { sessionId: string; feel: SessionFeel | null; note: string }) => {
      const { error } = await supabase.rpc('save_display_session_log', { _session_id: sessionId, _feel: feel ?? '', _note: note });
      if (error) throw error;
    },
    onSuccess: (_result, { sessionId }) => {
      toast.success('Saved to your class log.');
      void queryClient.invalidateQueries({ queryKey: ['display-log', sessionId] });
      void queryClient.invalidateQueries({ queryKey: ['display-history'] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export interface ClassPlan { scheduleId: string; templateId: string; title: string; minutes: number | null; note: string | null }

/** Workouts planned for classes this account runs, by class. */
export function useClassPlans() {
  return useQuery({
    queryKey: ['class-plans'],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('class_workout_plans').select('schedule_id,template_id,title,minutes,handoff_note').order('updated_at', { ascending: false }).limit(300);
      if (error) throw error;
      return new Map((data ?? []).map(row => [row.schedule_id, { scheduleId: row.schedule_id, templateId: row.template_id, title: row.title, minutes: row.minutes, note: row.handoff_note } satisfies ClassPlan]));
    },
  });
}

/** Workouts currently loaded on the studio screen, by class. */
export function useActiveDisplays() {
  return useQuery({
    queryKey: ['display-active'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('display_sessions').select('id,schedule_id,title').neq('status', 'ended').not('schedule_id', 'is', null);
      if (error) throw error;
      return new Map((data ?? []).map(row => [row.schedule_id as string, row]));
    },
  });
}

/** Plans a workout for a class, or removes the plan when `templateId` is null. */
export function usePlanClassWorkout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ scheduleId, templateId, note }: { scheduleId: string; templateId: string | null; note: string }) => {
      // The function treats a missing workout as "remove the plan"; the generated type only knows the string case.
      const { error } = await supabase.rpc('plan_class_workout', { _schedule_id: scheduleId, _template_id: templateId as string, _note: note });
      if (error) throw error;
      return templateId;
    },
    onSuccess: templateId => {
      toast.success(templateId ? 'Workout planned for this class.' : 'Plan removed.');
      void queryClient.invalidateQueries({ queryKey: ['class-plans'] });
      void queryClient.invalidateQueries({ queryKey: ['workout-templates'] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
}
