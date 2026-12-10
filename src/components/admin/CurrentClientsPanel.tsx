import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, ShieldCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { currentClientDirectory } from '@/lib/currentClients';
import { formatStudioDate } from '@/lib/studioTime';

const PAGE_SIZE = 25;
export function CurrentClientsPanel({ search }: { search: string }) {
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: ['owner-current-clients'],
    queryFn: async () => {
      const [snapshot, transfers, settings] = await Promise.all([
        supabase.from('winback_contacts').select('email,full_name,phone,classes,last_attended').eq('segment', 'active').order('full_name').limit(2000),
        supabase.from('member_imports').select('email,first_name,last_name,plan_key,credits,source_pass,next_billing_date,credits_expire_on,status').eq('environment', 'live').limit(2000),
        supabase.from('app_settings').select('member_communications_locked').eq('id', 1).single(),
      ]);
      if (snapshot.error) throw snapshot.error;
      if (transfers.error) throw transfers.error;
      if (settings.error) throw settings.error;
      return { rows: currentClientDirectory(snapshot.data ?? [], transfers.data ?? []), locked: settings.data.member_communications_locked !== false };
    },
  });
  if (query.isLoading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading current clients" /></div>;
  if (query.isError) return <div role="alert" className="space-y-3"><p>Current clients could not be loaded.</p><Button variant="outline" onClick={() => void query.refetch()}>Try again</Button></div>;
  const all = query.data?.rows ?? [];
  const rows = all.filter(row => `${row.full_name} ${row.email ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()) && (filter === 'all' || (filter === 'memberships' ? Boolean(row.transfer?.plan_key) : filter === 'packs' ? Boolean(row.transfer && !row.transfer.plan_key) : !row.transfer)));
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1));
  return <div className="space-y-4">
    <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div><p className="font-medium">{all.length} current clients · PunchPass snapshot</p><p className="text-sm text-muted-foreground">{all.filter(row => row.transfer).length} transfers staged · App activation is separate</p></div>
      <Badge variant="outline" className="w-fit gap-2 whitespace-normal"><ShieldCheck className="h-4 w-4 shrink-0" />{query.data?.locked ? 'Pre-launch: client communications blocked' : 'Client communications unlocked'}</Badge>
    </div>
    <Select value={filter} onValueChange={value => { setFilter(value); setPage(0); }}><SelectTrigger className="sm:w-64" aria-label="Filter current clients"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All current clients</SelectItem><SelectItem value="memberships">Membership transfers</SelectItem><SelectItem value="packs">Class-pack transfers</SelectItem><SelectItem value="review">Other passes / not staged</SelectItem></SelectContent></Select>
    <ul className="divide-y border-y">{rows.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map(row => <li key={row.email ?? row.full_name} className="flex flex-col gap-2 py-4 sm:flex-row sm:justify-between sm:gap-6">
      <div className="min-w-0"><p className="font-semibold break-words">{row.full_name || row.email || 'Name not supplied'}</p><p className="text-sm text-muted-foreground break-all">{row.email}</p>{row.phone && <p className="text-sm text-muted-foreground">{row.phone}</p>}{row.classes > 0 && <p className="mt-1 text-sm text-muted-foreground">{row.classes} recorded classes{row.last_attended ? ` · Last attended ${formatStudioDate(row.last_attended)}` : ''}</p>}</div>
      <div className="min-w-0 space-y-1 sm:max-w-sm sm:text-right"><Badge variant="outline">{row.transfer?.plan_key ? 'Membership' : row.transfer ? 'Class pack' : 'Pass on file'}</Badge><p className="text-sm break-words">{row.transfer?.source_pass || 'Pass details not staged for transfer'}</p>{row.transfer && <><p className="text-sm">{row.transfer.plan_key === 'drake_longevity_four_week' ? 'Unlimited' : `${row.transfer.credits} classes remaining`}</p>{row.transfer.next_billing_date && <p className="text-sm text-muted-foreground">Billing start: {formatStudioDate(row.transfer.next_billing_date)}</p>}{row.transfer.credits_expire_on && <p className="text-sm text-muted-foreground">Punch expiry: {formatStudioDate(row.transfer.credits_expire_on)}</p>}<p className="text-sm text-muted-foreground">{row.transfer.status === 'claimed' ? 'Transfer activated' : row.transfer.status === 'invited' ? 'Transfer invited' : 'Transfer staged · Not activated'}</p></>}</div>
    </li>)}</ul>
    {!rows.length && <p className="py-8 text-muted-foreground">No current clients match.</p>}
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{rows.length} clients · Page {currentPage + 1} of {Math.max(1, Math.ceil(rows.length / PAGE_SIZE))}</p><div className="flex gap-2"><Button variant="outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button><Button variant="outline" disabled={(currentPage + 1) * PAGE_SIZE >= rows.length} onClick={() => setPage(currentPage + 1)}>Next</Button></div></div>
  </div>;
}