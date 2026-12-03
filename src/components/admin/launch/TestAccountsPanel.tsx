import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';
import { formatStudio } from '@/lib/studioTime';

const emailSchema = z.string().trim().toLowerCase().email().max(254);

/** Sign-ins that may use test mode (test cards, test bookings). Everyone else is refused by the database, so nobody can book real classes for free. */
export function TestAccountsPanel() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const query = useQuery({
    queryKey: ['test-accounts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('test_accounts').select('email,note,created_at').order('created_at');
      if (error) throw error;
      return data ?? [];
    },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['test-accounts'] });

  async function add(event: FormEvent) {
    event.preventDefault();
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) { toast.error('Enter a valid email address.'); return; }
    setBusy('add');
    const { error } = await supabase.from('test_accounts').insert({ email: parsed.data, note: note.trim().slice(0, 200) || null, added_by: user?.id ?? null });
    setBusy('');
    if (error) { toast.error(error.code === '23505' ? 'That sign-in is already a test account.' : error.message); return; }
    setEmail(''); setNote('');
    toast.success(`${parsed.data} can now use test mode`);
    await refresh();
  }
  async function remove(target: string) {
    setBusy(target);
    const { error } = await supabase.from('test_accounts').delete().eq('email', target);
    setBusy('');
    if (error) { toast.error(error.message); return; }
    toast.success(`${target} can no longer use test mode`);
    await refresh();
  }

  return (
    <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
      <div className="flex items-start gap-3">
        <FlaskConical className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div>
          <h2 className="font-hero text-lg uppercase">Test accounts ({query.data?.length ?? 0})</h2>
          <p className="text-sm text-muted-foreground">These sign-ins can use test mode in the preview: test cards and practice bookings. Admins, coaches and the front desk are always included; everyone else is refused. A practice booking holds a real spot in the class until it is cancelled.</p>
        </div>
      </div>
      <form onSubmit={add} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div className="space-y-1.5"><Label htmlFor="test-email">Email</Label><Input id="test-email" type="email" autoComplete="off" value={email} onChange={event => setEmail(event.target.value)} required /></div>
        <div className="space-y-1.5"><Label htmlFor="test-note">Note (optional)</Label><Input id="test-note" value={note} maxLength={200} onChange={event => setNote(event.target.value)} /></div>
        <Button type="submit" disabled={busy === 'add'}>{busy === 'add' ? 'Adding…' : 'Add test account'}</Button>
      </form>
      {query.isLoading ? <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Loading test accounts" /></div>
        : query.error ? <p role="alert" className="rounded-lg border border-destructive p-4 text-sm text-destructive">{(query.error as Error).message}</p>
        : (query.data ?? []).length === 0 ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No extra test accounts. Only staff can use test mode.</p> : (
          <ul className="divide-y rounded-lg border">
            {(query.data ?? []).map(account => (
              <li key={account.email} className="flex items-center gap-3 p-3 text-sm">
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{account.email}</span><span className="block truncate text-muted-foreground">Added {formatStudio(account.created_at, { month: 'short', day: 'numeric' })}{account.note ? ` · ${account.note}` : ''}</span></span>
                <Button variant="ghost" size="icon" aria-label={`Remove ${account.email} from test accounts`} disabled={busy === account.email} onClick={() => remove(account.email)}><Trash2 className="h-4 w-4" /></Button>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
