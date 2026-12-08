import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FEEL_LABELS, useSaveSessionLog, type SessionFeel } from '@/hooks/useWorkouts';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

const NOTE_LIMIT = 1000;

/** The coach's private note on a finished studio session. It is stored apart from the session, so it can never reach the studio screen. */
export function SessionNoteForm({ sessionId, dark, onSaved }: { sessionId: string; dark?: boolean; onSaved?: () => void }) {
  const save = useSaveSessionLog();
  const saved = useQuery({
    queryKey: ['display-log', sessionId],
    queryFn: async () => {
      const { data, error } = await supabase.from('display_session_logs').select('feel,note').eq('session_id', sessionId).maybeSingle();
      if (error) throw error;
      return { feel: (data?.feel ?? null) as SessionFeel | null, note: data?.note ?? '' };
    },
  });
  const [feel, setFeel] = useState<SessionFeel | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => {
    if (saved.data) { setFeel(saved.data.feel); setNote(saved.data.note); }
  }, [saved.data]);

  if (saved.isLoading) return <div className="flex justify-center py-4"><Loader2 className={cn('h-5 w-5 animate-spin', dark ? 'text-drake-gold' : 'text-primary')} aria-label="Loading note" /></div>;
  if (saved.isError) return <p role="alert" className={cn('text-sm', dark ? 'text-white/75' : 'text-destructive')}>Your note could not be loaded. Check your connection and reopen this session.</p>;

  const savedNote = saved.data ?? { feel: null, note: '' };
  const dirty = feel !== savedNote.feel || note.trim() !== savedNote.note;
  const noteId = `session-note-${sessionId}`;
  return (
    <form
      className="space-y-4 text-left"
      onSubmit={event => { event.preventDefault(); if (save.isPending) return; save.mutate({ sessionId, feel, note }, { onSuccess: onSaved }); }}
    >
      <fieldset disabled={save.isPending}>
        <legend className={cn('text-sm font-medium', dark && 'text-white')}>How did it land?</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {(Object.keys(FEEL_LABELS) as SessionFeel[]).map(value => (
            <button
              key={value} type="button" aria-pressed={feel === value}
              onClick={() => setFeel(feel === value ? null : value)}
              className={cn(
                'min-h-11 rounded-xl px-2 text-sm font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2',
                dark
                  ? 'bg-white/10 text-white hover:bg-white/15 focus-visible:ring-drake-gold aria-pressed:bg-drake-gold aria-pressed:text-drake-dark'
                  : 'border bg-background hover:bg-muted focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground',
              )}
            >
              {FEEL_LABELS[value]}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor={noteId} className={cn(dark && 'text-white')}>Note for next time</Label>
        <Textarea
          id={noteId} disabled={save.isPending} rows={3} maxLength={NOTE_LIMIT} value={note} onChange={event => setNote(event.target.value)}
          placeholder="What to keep, swap or shorten"
          className={cn(dark && 'border-white/20 bg-white/5 text-white placeholder:text-white/40')}
        />
        <p className={cn('text-xs', dark ? 'text-white/55' : 'text-muted-foreground')}>
          About the session, not about individual members. Only you, the class coach and admins can read it; it never appears on the studio screen.
        </p>
      </div>
      <Button loading={save.isPending} loadingText="Saving…" type="submit" variant={dark ? 'gold' : 'default'} className="h-12 w-full" disabled={!dirty || save.isPending}>

        {dirty || (!savedNote.feel && !savedNote.note) ? 'Save to class log' : 'Saved'}
      </Button>
    </form>
  );
}
