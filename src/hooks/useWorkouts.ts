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
