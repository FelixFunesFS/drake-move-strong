import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';
import { amountWithUnit, crossedMilestone, formatAmount, type Challenge, type ChallengeDetail, type ChallengeOverview } from '@/lib/challenges';

export const challengeKeys = {
  all: ['challenges'] as const,
  overview: (userId?: string) => ['challenges', 'overview', userId] as const,
  detail: (id?: string, userId?: string) => ['challenges', 'detail', id, userId] as const,
  admin: ['challenges', 'admin'] as const,
  participants: (id?: string) => ['challenges', 'admin', 'participants', id] as const,
  memberEntries: (id?: string, userId?: string) => ['challenges', 'admin', 'entries', id, userId] as const,
};

/** The challenge routines answer in the member's words; anything technical gets a plain fallback. */
export function challengeError(error: unknown): string {
  const message = (error as { message?: string } | null)?.message ?? '';
  if (!message || /fetch|network|jwt|permission denied|violates|does not exist|schema cache|syntax|invalid input/i.test(message)) {
    return "That didn't go through. Check your connection and try again.";
  }
  return message;
}

interface LogResult { entry_id: string; amount: number; day: string; previous_total: number; total: number; target: number; just_completed: boolean }

/** Open challenges and the ones this member has joined, with their own progress. */
export function useChallengeOverview() {
  const { user } = useAuth();
  return useQuery({
    queryKey: challengeKeys.overview(user?.id),
    enabled: Boolean(user?.id),
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('challenge_overview');
      if (error) throw error;
      return data as unknown as ChallengeOverview;
    },
  });
}

export function useChallengeDetail(id?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: challengeKeys.detail(id, user?.id),
    enabled: Boolean(user?.id && id),
    staleTime: 15_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('challenge_detail', { _challenge: id! });
      if (error) throw error;
      return data as unknown as ChallengeDetail;
    },
  });
}

/** Joining, logging and leaving. Totals come back from the database; nothing is added up on the phone. */
export function useChallengeActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: challengeKeys.all });
  const fail = (error: unknown) => { toast.error(challengeError(error)); };

  const removeEntry = useMutation({
    mutationFn: async (entryId: string) => {
      const { error } = await supabase.rpc('remove_challenge_log', { _log: entryId });
      if (error) throw error;
    },
    onSuccess: () => { toast('Entry removed'); return refresh(); },
    onError: fail,
  });

  const log = useMutation({
    mutationFn: async ({ challenge, amount, day, note }: { challenge: Challenge; amount: number; day?: string; note?: string }) => {
      const { data, error } = await supabase.rpc('log_challenge_progress', {
        _challenge: challenge.id, _amount: amount, ...(day ? { _day: day } : {}), ...(note?.trim() ? { _note: note.trim() } : {}),
      });
      if (error) throw error;
      return data as unknown as LogResult;
    },
    onSuccess: (result, { challenge }) => {
      const action = { label: 'Undo', onClick: () => removeEntry.mutate(result.entry_id) };
      const description = `${formatAmount(Number(result.total), challenge.decimals)} of ${amountWithUnit(challenge, challenge.target)}`;
      const milestone = crossedMilestone(Number(result.previous_total), Number(result.total), challenge.target);
      if (result.just_completed) toast.success(`You did it — ${challenge.title} complete!`, { description, duration: 9000, action });
      else if (milestone) toast.success(`${Math.round(milestone * 100)}% of the way there`, { description, duration: 6000, action });
      else toast.success(`+${amountWithUnit(challenge, Number(result.amount))} logged`, { description, action });
      return refresh();
    },
    onError: fail,
  });

  const join = useMutation({
    mutationFn: async ({ challenge, onBoard }: { challenge: Challenge; onBoard: boolean }) => {
      const { error } = await supabase.rpc('join_challenge', { _challenge: challenge.id, _on_board: onBoard });
      if (error) throw error;
    },
    onSuccess: (_data, { challenge }) => { toast.success(`You're in: ${challenge.title}`); return refresh(); },
    onError: fail,
  });

  const setBoard = useMutation({
    mutationFn: async ({ challengeId, onBoard }: { challengeId: string; onBoard: boolean }) => {
      const { error } = await supabase.rpc('set_challenge_board', { _challenge: challengeId, _on_board: onBoard });
      if (error) throw error;
    },
    onSuccess: (_data, { onBoard }) => { toast(onBoard ? 'Your name is on the studio board' : 'Your name is hidden from the studio board'); return refresh(); },
    onError: fail,
  });

  const leave = useMutation({
    mutationFn: async (challengeId: string) => {
      const { error } = await supabase.rpc('leave_challenge', { _challenge: challengeId });
      if (error) throw error;
    },
    onSuccess: () => { toast('You left the challenge'); return refresh(); },
    onError: fail,
  });

  return { log, removeEntry, join, setBoard, leave };
}
