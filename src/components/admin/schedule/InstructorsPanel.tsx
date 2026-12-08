import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, ShieldCheck, UserMinus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { StaffRole, coachEligible, useStaffAccounts } from './shared';

const ROLE_LABEL: Record<StaffRole, string> = { admin: 'Admin', coach: 'Coach', front_desk: 'Front desk' };

export default function InstructorsPanel() {
  const queryClient = useQueryClient();
  const staff = useStaffAccounts();
  const [email, setEmail] = useState('');
  const [newRole, setNewRole] = useState<'coach' | 'front_desk'>('coach');
  const refresh = () => { for (const key of ['staff-accounts', 'instructor-links', 'admin-sessions']) void queryClient.invalidateQueries({ queryKey: [key] }); };

  const links = useQuery({
    queryKey: ['instructor-links'],
    queryFn: async () => {
      const [sessions, templates, assignments] = await Promise.all([
        supabase.from('class_schedules').select('instructor_name').gte('start_time', new Date().toISOString()).not('instructor_name', 'is', null).limit(1000),
        supabase.from('class_templates').select('instructor_name').not('instructor_name', 'is', null),
        supabase.from('instructor_assignments').select('instructor_key,instructor_name,coach_id'),
      ]);
      for (const result of [sessions, templates, assignments]) if (result.error) throw result.error;
      const names = new Map<string, { name: string; sessions: number }>();
      for (const row of sessions.data ?? []) { const key = row.instructor_name!.trim().toLowerCase(); const entry = names.get(key) ?? { name: row.instructor_name!.trim(), sessions: 0 }; entry.sessions += 1; names.set(key, entry); }
      for (const row of templates.data ?? []) { const key = row.instructor_name!.trim().toLowerCase(); if (!names.has(key)) names.set(key, { name: row.instructor_name!.trim(), sessions: 0 }); }
      for (const row of assignments.data ?? []) if (!names.has(row.instructor_key)) names.set(row.instructor_key, { name: row.instructor_name, sessions: 0 });
      const linked = new Map((assignments.data ?? []).map(row => [row.instructor_key, row.coach_id]));
      return [...names.entries()].map(([key, entry]) => ({ key, ...entry, coachId: linked.get(key) ?? null })).sort((a, b) => a.name.localeCompare(b.name));
    },
  });

  const link = useMutation({
    mutationFn: async ({ key, name, coachId }: { key: string; name: string; coachId: string | null }) => {
      const result = coachId
        ? await supabase.from('instructor_assignments').upsert({ instructor_key: key, instructor_name: name, coach_id: coachId })
        : await supabase.from('instructor_assignments').delete().eq('instructor_key', key);
      if (result.error) throw result.error;
    },
    onSuccess: () => { toast.success('Instructor link saved. Upcoming classes now show on that coach’s roster.'); refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });

  const grant = useMutation({
    mutationFn: async () => {
      const address = email.trim().toLowerCase();
      const { data: profile, error } = await supabase.from('profiles').select('id').ilike('email', address).maybeSingle();
      if (error) throw error;
      if (!profile) throw new Error('No account uses that email yet. Ask them to create a member account first.');
      const existing = await supabase.from('user_roles').select('id').eq('user_id', profile.id).eq('role', newRole).maybeSingle();
      if (existing.data) throw new Error('That account already has this role.');
      const inserted = await supabase.from('user_roles').insert({ user_id: profile.id, role: newRole });
      if (inserted.error) throw inserted.error;
    },
    onSuccess: () => { toast.success(`${ROLE_LABEL[newRole]} access granted`); setEmail(''); refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });

  const revoke = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: StaffRole }) => {
      const { error } = await supabase.from('user_roles').delete().eq('user_id', userId).eq('role', role);
      if (error) throw error;
    },
    onSuccess: () => { toast.success('Access removed'); refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });

  const coaches = (staff.data ?? []).filter(coachEligible);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Instructor names</CardTitle><CardDescription>Link each name shown on the schedule to a coach account. The coach then sees those classes and can check members in. A name alone never grants access.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {links.isLoading && <Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Loading instructors" />}
          {links.isError && <p role="alert" className="text-sm text-destructive">{(links.error as Error).message}</p>}
          {links.data?.length === 0 && <p className="text-sm text-muted-foreground">No instructor names on upcoming classes yet.</p>}
          {(links.data ?? []).map(item => (
            <div key={item.key} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div><p className="font-medium">{item.name}</p><p className="text-sm text-muted-foreground">{item.sessions} upcoming class{item.sessions === 1 ? '' : 'es'}</p></div>
              <Select value={item.coachId ?? 'none'} disabled={link.isPending} onValueChange={value => link.mutate({ key: item.key, name: item.name, coachId: value === 'none' ? null : value })}>
                <SelectTrigger className="sm:w-56" aria-label={`Coach account for ${item.name}`}><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="none">Not linked</SelectItem>{coaches.map(account => <SelectItem key={account.id} value={account.id}>{account.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          ))}
          {coaches.length === 0 && staff.data && <p className="text-sm text-muted-foreground">Give someone the Coach role first, then link their name here.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Staff access</CardTitle><CardDescription>Coaches see their rosters and assigned members. Front desk can only check members in to today’s classes on the studio tablet.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <form className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end" onSubmit={event => { event.preventDefault(); grant.mutate(); }}>
            <div className="space-y-1.5"><Label htmlFor="staff-email">Account email</Label><Input id="staff-email" type="email" required value={email} onChange={event => setEmail(event.target.value)} /></div>
            <Select value={newRole} onValueChange={value => setNewRole(value as 'coach' | 'front_desk')}>
              <SelectTrigger className="sm:w-36" aria-label="Role to grant"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="coach">Coach</SelectItem><SelectItem value="front_desk">Front desk</SelectItem></SelectContent>
            </Select>
            <Button loading={grant.isPending} loadingText="Granting…" type="submit" disabled={grant.isPending}><ShieldCheck className="h-4 w-4" />{'Grant access'}</Button>
          </form>
          {staff.isLoading && <Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Loading staff" />}
          <ul className="divide-y">
            {(staff.data ?? []).map(account => (
              <li key={account.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0"><p className="truncate font-medium">{account.name}</p><p className="truncate text-sm text-muted-foreground">{account.email}</p></div>
                <div className="flex flex-wrap items-center gap-2">
                  {account.roles.map(role => role === 'admin'
                    ? <Badge key={role}>{ROLE_LABEL[role]}</Badge>
                    : <Button loading={revoke.isPending} loadingText="Removing…" key={role} size="sm" variant="outline" disabled={revoke.isPending} onClick={() => revoke.mutate({ userId: account.id, role })}><UserMinus className="h-4 w-4" />Remove {ROLE_LABEL[role]}</Button>)}
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
