import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { contentArchivePatch, contentRestorePatch } from '@/lib/contentArchive';

export type UndoableContentTable = 'videos' | 'video_categories' | 'exercises' | 'member_workout_plans';

export interface UndoableContentInput {
  table: UndoableContentTable;
  id: string;
  label: string;
  /** Omit for content without an active switch, such as member workout plans. */
  wasActive?: boolean | null;
  queryKeys: QueryKey[];
}

export function showUndoToast(message: string, onUndo: () => void) {
  toast.success(message, {
    duration: 8_000,
    action: { label: 'Undo', onClick: onUndo },
  });
}

/** Shared soft-delete flow for everyday staff content. Legal and financial records never use this hook. */
export function useUndoableContent() {
  const queryClient = useQueryClient();
  const refresh = (input: UndoableContentInput) => {
    for (const queryKey of input.queryKeys) void queryClient.invalidateQueries({ queryKey });
  };

  const restore = useMutation({
    mutationFn: async (input: UndoableContentInput) => {
      const { error } = await supabase
        .from(input.table)
        .update(contentRestorePatch(input.wasActive))
        .eq('id', input.id);
      if (error) throw error;
    },
    onSuccess: (_result, input) => {
      refresh(input);
      toast.success(`${input.label} restored`);
    },
    onError: (_error, input) => toast.error(`${input.label} could not be restored. Check your connection and try again.`),
  });

  const remove = useMutation({
    mutationFn: async (input: UndoableContentInput) => {
      const { error } = await supabase
        .from(input.table)
        .update(contentArchivePatch(new Date().toISOString(), input.wasActive))
        .eq('id', input.id);
      if (error) throw error;
    },
    onSuccess: (_result, input) => {
      refresh(input);
      showUndoToast(`${input.label} removed`, () => restore.mutate(input));
    },
    onError: (_error, input) => toast.error(`${input.label} could not be removed. Check your connection and try again.`),
  });

  return {
    remove: remove.mutate,
    isRemoving: remove.isPending,
    removingId: remove.variables?.id,
    isRestoring: restore.isPending,
  };
}
