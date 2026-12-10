import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Loader2, Mail, User } from 'lucide-react';
import { IntakeButton, IntakeList, useIntakeIndex } from '@/components/intake/IntakeRecords';
import { SearchField } from '@/components/SearchField';
import { SEO } from '@/components/SEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useSearchQuery } from '@/hooks/useSearchQuery';
import { supabase } from '@/integrations/supabase/client';
import { matchesPerson, personName } from '@/lib/people';
import { formatStudio } from '@/lib/studioTime';
import { CurrentClientsPanel } from '@/components/admin/CurrentClientsPanel';

/** Every member account with its current membership, plus submitted training intakes. */
export default function AdminMembers() {
  const intakes = useIntakeIndex();
  const [search, setSearch] = useSearchQuery();
  const members = useQuery({
    queryKey: ['admin-members'],
    staleTime: 60_000,
    queryFn: async () => {
      const [profiles, memberships] = await Promise.all([
        supabase.from('profiles').select('id,email,first_name,last_name,created_at').order('created_at', { ascending: false }),
        supabase.from('memberships').select('user_id,remaining_credits,membership_plans(name)').eq('status', 'active'),
      ]);
      if (profiles.error) throw profiles.error;
      if (memberships.error) throw memberships.error;
      const active = new Map((memberships.data ?? []).map(row => [row.user_id, row]));
      return (profiles.data ?? []).map(profile => {
        const membership = active.get(profile.id);
        return { ...profile, planName: membership ? membership.membership_plans?.name || 'Unknown' : null, credits: membership?.remaining_credits ?? null };
      });
    },
  });
  const shown = (members.data ?? []).filter(member => matchesPerson(member, search));

  return (
    <>
      <SEO title="Manage Members" description="View and manage Drake Fitness member accounts and memberships." />
      <div className="space-y-6">
        <div>
          <h1 className="font-hero text-3xl uppercase md:text-4xl">Members</h1>
          {members.data && <p className="mt-1 text-muted-foreground">Current clients, transfers and {members.data.length} app accounts</p>}
        </div>
        <SearchField label="Search by name or email" value={search} onChange={setSearch} />

        <Tabs defaultValue="current">
          <TabsList className="grid h-auto w-full grid-cols-3"><TabsTrigger value="current" className="whitespace-normal">Current clients</TabsTrigger><TabsTrigger value="members" className="whitespace-normal">App accounts</TabsTrigger><TabsTrigger value="intakes">Intakes</TabsTrigger></TabsList>
          <TabsContent value="current"><CurrentClientsPanel search={search} /></TabsContent>
          <TabsContent value="intakes"><IntakeList records={intakes.data || []} query={search} unavailable={intakes.isError} /></TabsContent>
          <TabsContent value="members">
            {members.isLoading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading members" /></div>}
            {members.isError && <div role="alert" className="space-y-3"><p className="text-destructive">Members could not be loaded. Check your connection and try again.</p><Button variant="outline" onClick={() => void members.refetch()}>Try again</Button></div>}
            {members.data && (
              <div className="grid gap-4">
                {shown.length === 0 ? (
                  <Card className="shadow-card">
                    <CardContent className="py-12 text-center">
                      <User className="mx-auto mb-4 h-12 w-12 text-muted-foreground" aria-hidden />
                      <p className="text-muted-foreground">{search ? 'No members match your search' : 'No members yet'}</p>
                    </CardContent>
                  </Card>
                ) : shown.map(member => (
                  <Card key={member.id} className="shadow-card">
                    <CardContent className="py-4">
                      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="mb-2 flex min-w-0 flex-wrap items-center gap-2">
                            <p className="truncate text-lg font-semibold">{personName(member, 'No name')}</p>
                            {member.planName ? <Badge variant="default" className="bg-primary">{member.planName}</Badge> : <Badge variant="outline">No Membership</Badge>}
                          </div>
                          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                            <span className="flex min-w-0 max-w-full items-center gap-1"><Mail className="h-4 w-4 shrink-0" aria-hidden /><span className="min-w-0 break-all">{member.email}</span></span>
                            <span className="flex items-center gap-1"><Calendar className="h-4 w-4" aria-hidden />Joined {formatStudio(member.created_at, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                            {member.credits !== null && <span className="font-medium text-primary">{member.credits} credits</span>}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <IntakeButton memberId={member.id} name={personName(member)} records={intakes.data || []} unavailable={intakes.isError} />
                          <Button asChild><Link to={`/admin/members/${member.id}`}>View Details</Link></Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
