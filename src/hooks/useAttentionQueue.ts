import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useMemberRequests } from '@/hooks/useMemberRequests';
import { supabase } from '@/integrations/supabase/client';
import { centsToUsd } from '@/lib/reportingMetrics';

export interface PastDueMember { user_id: string; member: string; email: string; phone?: string | null; since: string | null; plan: string }
interface Signals { past_due: PastDueMember[]; outstanding_cents: number; failed_messages: number }
export interface Enquiry { key: string; source: 'website' | 'chat'; id: string; name: string; email: string | null; phone: string | null; topic: string | null; message: string | null; created_at: string }

const ENQUIRIES = ['admin-requests', 'enquiries'];
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Everything waiting on the owner, from one place: requests to decide, people to contact and loose ends. */
export function useAttentionQueue(signals: Signals | undefined) {
  const requests = useMemberRequests();
  const deletions = useQuery({
    queryKey: ['admin-requests', 'deletion-count'],
    queryFn: async () => { const { count, error } = await supabase.from('account_requests').select('id', { count: 'exact', head: true }).eq('status', 'requested'); if (error) throw error; return count ?? 0; },
  });
  const enquiries = useQuery({
    queryKey: ENQUIRIES,
    queryFn: async () => {
      const [website, chat] = await Promise.all([
        supabase.from('contact_submissions').select('id,first_name,last_name,email,phone,interest,message,created_at').eq('status', 'new').order('created_at', { ascending: false }).limit(60),
        supabase.from('leads').select('id,name,email,phone,interest,conversation_summary,created_at').eq('status', 'new').order('created_at', { ascending: false }).limit(60),
      ]);
      if (website.error) throw website.error;
      if (chat.error) throw chat.error;
      return [
        ...(website.data ?? []).map((row): Enquiry => ({ key: `website:${row.id}`, source: 'website', id: row.id, name: `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim() || row.email, email: row.email, phone: row.phone, topic: row.interest, message: row.message, created_at: row.created_at })),
        ...(chat.data ?? []).map((row): Enquiry => ({ key: `chat:${row.id}`, source: 'chat', id: row.id, name: row.name || row.email || 'Website visitor', email: row.email, phone: row.phone, topic: row.interest, message: row.conversation_summary, created_at: row.created_at })),
      ].sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
  });
  const holds = (requests.data?.holds ?? []).filter(hold => hold.status === 'requested');
  const consultations = (requests.data?.consultations ?? []).filter(item => item.status === 'new');
  const pastDue = signals?.past_due ?? [];
  const looseEnds = signals ? [
    (deletions.data ?? 0) > 0 && { label: `${plural(deletions.data ?? 0, 'account deletion request')} to complete within 30 days`, to: '/admin/billing-settings?tab=requests' },
    signals.outstanding_cents > 0 && { label: `${centsToUsd(signals.outstanding_cents)} in unpaid invoices`, to: '/admin/reports?tab=revenue' },
    signals.failed_messages > 0 && { label: `${plural(signals.failed_messages, 'email')} failed to send in the last 2 days`, to: '/admin/messaging?tab=activity' },
  ].filter((item): item is { label: string; to: string } => Boolean(item)) : [];
  return {
    holds, consultations, pastDue, enquiries: enquiries.data ?? [], looseEnds,
    total: holds.length + consultations.length + pastDue.length + (enquiries.data?.length ?? 0) + looseEnds.length,
    /** False until every source has answered, so "all clear" is never shown early. */
    ready: Boolean(signals) && !requests.isLoading && !deletions.isLoading && !enquiries.isLoading,
  };
}
export type AttentionQueue = ReturnType<typeof useAttentionQueue>;

/** Marks website and chat enquiries as handled (or puts them back); the list updates before the server answers. */
export function useEnquiryStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ items, handled }: { items: Enquiry[]; handled: boolean }) => {
      const website = items.filter(item => item.source === 'website').map(item => item.id);
      const chat = items.filter(item => item.source === 'chat').map(item => item.id);
      if (website.length) { const { error } = await supabase.from('contact_submissions').update({ status: handled ? 'handled' : 'new' }).in('id', website); if (error) throw error; }
      if (chat.length) { const { error } = await supabase.from('leads').update({ status: handled ? 'contacted' : 'new' }).in('id', chat); if (error) throw error; }
    },
    onMutate: async ({ items, handled }) => {
      await queryClient.cancelQueries({ queryKey: ENQUIRIES });
      const previous = queryClient.getQueryData<Enquiry[]>(ENQUIRIES);
      const gone = new Set(items.map(item => item.key));
      if (handled) queryClient.setQueryData<Enquiry[]>(ENQUIRIES, current => (current ?? []).filter(item => !gone.has(item.key)));
      return { previous };
    },
    onError: (error: Error, _variables, context) => { queryClient.setQueryData(ENQUIRIES, context?.previous); toast.error(error.message); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ENQUIRIES }),
  });
}
