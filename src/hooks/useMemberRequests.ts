import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

export interface Person { first_name: string | null; last_name: string | null; email: string; phone: string | null }
export interface Hold { id: string; user_id: string; weeks: number; reason: string; status: string; environment: string; starts_at: string | null; ends_at: string | null; created_at: string; profiles: Person | null; memberships: { billing_period_end: string | null } | null }
export interface Consultation { id: string; user_id: string; goals: string; availability: string | null; status: string; admin_notes: string | null; created_at: string; profiles: Person | null }

export const personName = (person: Pick<Person, 'first_name' | 'last_name' | 'email'> | null) => `${person?.first_name ?? ''} ${person?.last_name ?? ''}`.trim() || person?.email || 'Member';
const PERSON = 'profiles(first_name,last_name,email,phone)';

/** Open member requests for the owner: membership holds (waiting or scheduled) and consultation requests still in progress. */
export function useMemberRequests() {
  return useQuery({
    queryKey: ['admin-requests'],
    queryFn: async () => {
      const [holds, consultations] = await Promise.all([
        supabase.from('membership_holds').select(`id,user_id,weeks,reason,status,environment,starts_at,ends_at,created_at,${PERSON},memberships(billing_period_end)`).in('status', ['requested', 'approved']).order('created_at', { ascending: false }).limit(100),
        supabase.from('consultation_requests').select(`id,user_id,goals,availability,status,admin_notes,created_at,${PERSON}`).in('status', ['new', 'contacted']).order('created_at', { ascending: false }).limit(100),
      ]);
      if (holds.error) throw holds.error;
      if (consultations.error) throw consultations.error;
      const now = Date.now();
      return {
        holds: ((holds.data ?? []) as unknown as Hold[]).filter(row => row.status === 'requested' || (row.ends_at && new Date(row.ends_at).getTime() > now)),
        consultations: (consultations.data ?? []) as unknown as Consultation[],
      };
    },
  });
}

/** Moves a consultation request along: contacted, scheduled or closed. */
export function useMoveConsultation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, to }: { id: string; to: string }) => { const { error } = await supabase.from('consultation_requests').update({ status: to }).eq('id', id); if (error) throw error; },
    onSuccess: () => { toast.success('Request updated'); void queryClient.invalidateQueries({ queryKey: ['admin-requests'] }); },
    onError: (error: Error) => toast.error(error.message),
  });
}
