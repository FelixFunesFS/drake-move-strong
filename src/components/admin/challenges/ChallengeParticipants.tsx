import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, Loader2, Trash2 } from 'lucide-react';
import { ReportTable, type Column } from '@/components/admin/reports/shared';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { challengeError, challengeKeys } from '@/hooks/useChallenges';
import { supabase } from '@/integrations/supabase/client';
import { formatStudio } from '@/lib/studioTime';
import { amountWithUnit, formatAmount, formatChallengeWeekday, type AdminChallenge, type ChallengeParticipant } from '@/lib/challenges';

const shortDate = (value: string | null) => (value ? formatStudio(value, { month: 'short', day: 'numeric' }) : null);

/** Who joined a challenge and how far they are. Opening a member lists their entries, where a mistaken one can be removed. */
export function ChallengeParticipants({ challenge, onClose }: { challenge: AdminChallenge | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [member, setMember] = useState<ChallengeParticipant | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const close = () => { setMember(null); setConfirming(null); onClose(); };

  const participants = useQuery({
    queryKey: challengeKeys.participants(challenge?.id),
    enabled: Boolean(challenge),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_challenge_participants', { _challenge: challenge!.id });
      if (error) throw error;
      return data as unknown as ChallengeParticipant[];
    },
  });
  const entries = useQuery({
    queryKey: challengeKeys.memberEntries(challenge?.id, member?.user_id),
    enabled: Boolean(challenge && member),
    queryFn: async () => {
      const { data, error } = await supabase.from('challenge_logs').select('id,amount,logged_for,note,created_at')
        .eq('challenge_id', challenge!.id).eq('user_id', member!.user_id).order('logged_for', { ascending: false }).order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      return data;
    },
  });
  const remove = useMutation({
    mutationFn: async (entryId: string) => {
      const { error } = await supabase.rpc('remove_challenge_log', { _log: entryId });
      if (error) throw error;
    },
    onSuccess: () => { toast('Entry removed and recorded in the audit trail'); setConfirming(null); return queryClient.invalidateQueries({ queryKey: challengeKeys.all }); },
    onError: error => { toast.error(challengeError(error)); },
  });

  if (!challenge) return null;
  const rows = participants.data ?? [];
  const current = member ? rows.find(row => row.user_id === member.user_id) ?? member : null;
  const columns: Column<ChallengeParticipant>[] = [
    { label: 'Member', value: row => row.name, render: row => <button type="button" onClick={() => setMember(row)} className="text-left font-medium text-link underline-offset-2 hover:underline">{row.name}</button> },
    { label: 'Email', value: row => row.email },
    { label: `Total ${challenge.unit_many}`, value: row => formatAmount(row.total, challenge.decimals), csv: row => row.total, align: 'right' },
    { label: 'Progress', value: row => `${Math.min(100, Math.floor((row.total / challenge.target) * 100))}%`, align: 'right' },
    { label: 'Days logged', value: row => row.days_logged, align: 'right' },
    { label: 'Last entry', value: row => shortDate(row.last_logged_at) ?? 'None yet' },
    { label: 'Finished', value: row => shortDate(row.completed_at) ?? '—' },
    { label: 'On the board', value: row => (row.on_board ? 'Yes' : 'Hidden') },
  ];

  return (
    <Dialog open onOpenChange={open => { if (!open) close(); }}>
      <DialogContent className="max-h-[92dvh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-hero text-2xl uppercase tracking-normal">{current ? current.name : challenge.title}</DialogTitle>
          <DialogDescription>
            {current
              ? `${amountWithUnit(challenge, current.total)} of ${formatAmount(challenge.target, challenge.decimals)} · joined ${shortDate(current.joined_at)}`
              : 'Tap a name to see that member\'s entries. Finishers have a date in the Finished column.'}
          </DialogDescription>
        </DialogHeader>

        {!current ? (
          participants.isLoading ? <div className="flex justify-center py-12"><Loader2 className="h-7 w-7 animate-spin text-primary" aria-label="Loading participants" /></div>
          : participants.isError ? <p role="alert" className="rounded-xl border border-destructive p-4 text-sm text-destructive">{challengeError(participants.error)}</p>
          : <ReportTable title="Participants" description={`${rows.length} joined · ${rows.filter(row => row.completed_at).length} finished`} columns={columns} rows={rows} filename={`challenge-${challenge.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`} empty="Nobody has joined yet. Members see the challenge on their home screen once it is published." />
        ) : (
          <div className="space-y-3">
            <Button variant="ghost" size="sm" onClick={() => { setMember(null); setConfirming(null); }} className="-ml-2 normal-case tracking-normal"><ArrowLeft className="h-4 w-4" />All participants</Button>
            {entries.isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-7 w-7 animate-spin text-primary" aria-label="Loading entries" /></div>
            : entries.isError ? <p role="alert" className="rounded-xl border border-destructive p-4 text-sm text-destructive">{challengeError(entries.error)}</p>
            : (entries.data ?? []).length === 0 ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No entries yet.</p>
            : (
              <ul className="divide-y divide-border rounded-xl border bg-card text-foreground">
                {(entries.data ?? []).map(entry => (
                  <li key={entry.id} className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-sm">
                    <span className="w-28 shrink-0 text-muted-foreground">{formatChallengeWeekday(entry.logged_for)}</span>
                    <span className="w-24 shrink-0 font-semibold tabular-nums">{amountWithUnit(challenge, Number(entry.amount))}</span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{entry.note || `Added ${formatStudio(entry.created_at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`}</span>
                    {confirming === entry.id ? (
                      <span className="flex items-center gap-1">
                        <Button loading={remove.isPending} loadingText="Removing…" size="sm" variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate(entry.id)} className="normal-case tracking-normal">Remove entry</Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirming(null)} className="normal-case tracking-normal">Keep</Button>
                      </span>
                    ) : (
                      <Button size="icon" variant="ghost" aria-label={`Remove the entry of ${amountWithUnit(challenge, Number(entry.amount))} on ${formatChallengeWeekday(entry.logged_for)}`} title="Remove a mistaken entry" onClick={() => setConfirming(entry.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">Removing an entry lowers this member's total straight away and is recorded with your name.</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
