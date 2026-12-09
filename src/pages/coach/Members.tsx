import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Dumbbell, Loader2, Mail, User } from 'lucide-react';
import { IntakeButton, useIntakeIndex } from '@/components/intake/IntakeRecords';
import { SearchField } from '@/components/SearchField';
import { SEO } from '@/components/SEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/contexts/LazyAuthContext';
import { useSearchQuery } from '@/hooks/useSearchQuery';
import { supabase } from '@/integrations/supabase/client';
import { matchesPerson, personName } from '@/lib/people';
import { formatStudioDate } from '@/lib/studioTime';

/** Members with an active workout plan from this coach. */
export default function CoachMembers() {
  const { user, isAdmin } = useAuth();
  const intakes = useIntakeIndex();
  const [search, setSearch] = useSearchQuery();
  const members = useQuery({
    queryKey: ['coach-members', user?.id],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    queryFn: async () => {
      const { data: plans, error } = await supabase
        .from('member_workout_plans')
        .select('user_id,start_date,workout_templates(name),profiles!member_workout_plans_user_id_fkey!inner(id,email,first_name,last_name)')
        .eq('coach_id', user?.id)
        .eq('status', 'active')
        .is('archived_at', null);
      if (error) throw error;
      const ids = [...new Set((plans ?? []).map(plan => plan.user_id))];
      const completed: Record<string, number> = {};
      if (ids.length > 0) {
        const { data: logs, error: logError } = await supabase.from('workout_logs').select('user_id').in('user_id', ids).not('completed_at', 'is', null);
        if (logError) throw logError;
        for (const log of logs ?? []) completed[log.user_id] = (completed[log.user_id] ?? 0) + 1;
      }
      return (plans ?? []).map(plan => ({
        id: plan.profiles.id, email: plan.profiles.email, first_name: plan.profiles.first_name, last_name: plan.profiles.last_name,
        planName: plan.workout_templates?.name || 'Custom plan', startDate: plan.start_date, workouts: completed[plan.user_id] ?? 0,
      }));
    },
  });
  const shown = (members.data ?? []).filter(member => matchesPerson(member, search));

  return (
    <>
      <SEO title="My Members" description="View and manage your assigned members." />
      <div className="space-y-6">
        <div>
          <h1 className="font-hero text-3xl uppercase md:text-4xl">My Members</h1>
          {members.data && <p className="mt-1 text-muted-foreground">{members.data.length} member{members.data.length === 1 ? '' : 's'} assigned to you</p>}
        </div>
        <SearchField label="Search by name or email" value={search} onChange={setSearch} />

        {members.isLoading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading members" /></div>}
        {members.isError && <div role="alert" className="space-y-3"><p className="text-destructive">Your members could not be loaded. Check your connection and try again.</p><Button variant="outline" onClick={() => void members.refetch()}>Try again</Button></div>}
        {members.data && (
          <div className="grid gap-4">
            {shown.length === 0 ? (
              <Card className="shadow-card">
                <CardContent className="py-12 text-center">
                  <User className="mx-auto mb-4 h-12 w-12 text-muted-foreground" aria-hidden />
                  <p className="text-muted-foreground">{search ? 'No members match your search' : 'No members assigned yet'}</p>
                  {!search && <p className="mt-2 text-sm text-muted-foreground">Members appear here when you assign them a workout plan.</p>}
                </CardContent>
              </Card>
            ) : shown.map(member => (
              <Card key={member.id} className="shadow-card">
                <CardContent className="py-4">
                  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 min-w-0">
                        <p className="truncate text-lg font-semibold">{personName(member, 'No name')}</p>
                        <Badge variant="default" className="mt-1 max-w-full whitespace-normal break-words bg-primary">{member.planName}</Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                        <span className="flex min-w-0 max-w-full items-center gap-1"><Mail className="h-4 w-4 shrink-0" aria-hidden /><span className="min-w-0 break-all">{member.email}</span></span>
                        <span className="flex items-center gap-1"><Calendar className="h-4 w-4" aria-hidden />Started {formatStudioDate(member.startDate)}</span>
                        <span className="flex items-center gap-1 font-medium text-primary"><Dumbbell className="h-4 w-4" aria-hidden />{member.workouts} workout{member.workouts === 1 ? '' : 's'}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <IntakeButton memberId={member.id} name={personName(member)} records={intakes.data || []} unavailable={intakes.isError} />
                      {isAdmin && <Button variant="outline" asChild><Link to={`/admin/members/${member.id}`}>Open billing</Link></Button>}
                      <Button asChild><Link to={`/coach/progress?member=${member.id}`}>View progress</Link></Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
