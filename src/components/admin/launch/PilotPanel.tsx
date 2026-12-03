import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';
import { formatStudio } from '@/lib/studioTime';

const emailSchema = z.string().trim().toLowerCase().email().max(254);

/** Pilot mode limits online booking and purchases to a short list of trusted members (and staff) while everyone else stays on PunchPass. */
export function PilotPanel() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const query = useQuery({
    queryKey: ['pilot-group'],
    queryFn: async () => {
      const [settings, members] = await Promise.all([
        supabase.from('app_settings').select('pilot_mode').eq('id', 1).maybeSingle(),
        supabase.from('pilot_members').select('email,note,created_at').order('created_at'),
      ]);
      if (settings.error) throw settings.error;
      if (members.error) throw members.error;
      return { on: Boolean(settings.data?.pilot_mode), members: members.data ?? [] };
    },
  });
  const refresh = async () => { await queryClient.invalidateQueries({ queryKey: ['pilot-group'] }); await queryClient.invalidateQueries({ queryKey: ['admin-cutover-readiness'] }); };

  async function toggle(on: boolean) {
    setBusy('mode');
    const { error } = await supabase.from('app_settings').update({ pilot_mode: on }).eq('id', 1);
    setBusy('');
    if (error) { toast.error(error.message); return; }
    toast.success(on ? 'Pilot mode is on: only the pilot group can book and buy online' : 'Pilot mode is off: every member can book and buy online');
    await refresh();
  }
  async function add(event: FormEvent) {
    event.preventDefault();
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) { toast.error('Enter a valid email address.'); return; }
    setBusy('add');
    const { error } = await supabase.from('pilot_members').insert({ email: parsed.data, note: note.trim().slice(0, 200) || null, added_by: user?.id ?? null });
    setBusy('');
    if (error) { toast.error(error.code === '23505' ? 'That person is already in the pilot group.' : error.message); return; }
    setEmail(''); setNote('');
    toast.success(`${parsed.data} added to the pilot group`);
    await refresh();
  }
  async function remove(target: string) {
    setBusy(target);
    const { error } = await supabase.from('pilot_members').delete().eq('email', target);
    setBusy('');
    if (error) { toast.error(error.message); return; }
    toast.success(`${target} removed from the pilot group`);
    await refresh();
  }

  if (query.isLoading) return <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading pilot group" /></div>;
  if (query.error || !query.data) return <p role="alert" className="rounded-xl border border-destructive p-4 text-destructive">{(query.error as Error)?.message ?? 'The pilot group could not be loaded.'}</p>;
  const { on, members } = query.data;

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 className="font-hero text-lg uppercase">Pilot mode is {on ? 'on' : 'off'}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{on
            ? 'Only the people below, plus admins and instructors, can book classes and buy online. Everyone else is asked to keep using PunchPass.'
            : 'Every member with an account can book classes and buy online. Turn pilot mode on to try the new system with 5 to 10 trusted members first.'}</p>
        </div>
        <div className="flex items-center gap-3"><Label htmlFor="pilot-mode">Pilot mode</Label><Switch id="pilot-mode" checked={on} disabled={busy === 'mode'} onCheckedChange={toggle} /></div>
      </section>

      <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
        <div><h2 className="font-hero text-lg uppercase">Pilot group ({members.length})</h2><p className="text-sm text-muted-foreground">Use the email address each person signs in with.</p></div>
        <form onSubmit={add} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-1.5"><Label htmlFor="pilot-email">Email</Label><Input id="pilot-email" type="email" autoComplete="off" value={email} onChange={event => setEmail(event.target.value)} required /></div>
          <div className="space-y-1.5"><Label htmlFor="pilot-note">Note (optional)</Label><Input id="pilot-note" value={note} maxLength={200} onChange={event => setNote(event.target.value)} /></div>
          <Button type="submit" disabled={busy === 'add'}><UserPlus className="h-4 w-4" />{busy === 'add' ? 'Adding…' : 'Add to pilot'}</Button>
        </form>
        {members.length === 0 ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Nobody is in the pilot group yet.</p> : (
          <ul className="divide-y rounded-lg border">
            {members.map(member => (
              <li key={member.email} className="flex items-center gap-3 p-3 text-sm">
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{member.email}</span><span className="block truncate text-muted-foreground">Added {formatStudio(member.created_at, { month: 'short', day: 'numeric' })}{member.note ? ` · ${member.note}` : ''}</span></span>
                <Button variant="ghost" size="icon" aria-label={`Remove ${member.email} from the pilot group`} disabled={busy === member.email} onClick={() => remove(member.email)}><Trash2 className="h-4 w-4" /></Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
