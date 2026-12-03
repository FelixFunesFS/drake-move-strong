import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const STAFF_ROLES = ['admin', 'coach', 'front_desk'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export interface StaffAccount { id: string; name: string; email: string; roles: StaffRole[] }

/** Accounts holding a staff role. Roles live in their own table; names on the schedule never grant access. */
export function useStaffAccounts() {
  return useQuery({
    queryKey: ['staff-accounts'],
    queryFn: async (): Promise<StaffAccount[]> => {
      const { data: roles, error } = await supabase.from('user_roles').select('user_id,role').in('role', [...STAFF_ROLES]);
      if (error) throw error;
      const ids = [...new Set((roles ?? []).map(row => row.user_id))];
      if (ids.length === 0) return [];
      const { data: profiles, error: profileError } = await supabase.from('profiles').select('id,first_name,last_name,email').in('id', ids);
      if (profileError) throw profileError;
      return (profiles ?? []).map(profile => ({
        id: profile.id,
        email: profile.email,
        name: `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() || profile.email,
        roles: (roles ?? []).filter(row => row.user_id === profile.id).map(row => row.role as StaffRole),
      })).sort((a, b) => a.name.localeCompare(b.name));
    },
  });
}

export function useClassTypes() {
  return useQuery({
    queryKey: ['class-types-active'],
    queryFn: async () => {
      const { data, error } = await supabase.from('class_types').select('id,name,default_duration,default_capacity').eq('is_active', true).order('sort_order').order('name');
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** A class is a class type in one format (studio or Zoom); reuse it or create it. */
export async function ensureClassId(classTypeId: string, isOnline: boolean): Promise<string> {
  let query = supabase.from('classes').select('id').eq('class_type_id', classTypeId).limit(1);
  query = isOnline ? query.eq('is_online', true) : query.or('is_online.is.null,is_online.eq.false');
  const existing = await query.maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) return existing.data.id;
  const created = await supabase.from('classes').insert({ class_type_id: classTypeId, is_online: isOnline, location: isOnline ? 'Zoom' : 'Drake Fitness Studio' }).select('id').single();
  if (created.error) throw created.error;
  return created.data.id;
}

export const coachEligible = (account: StaffAccount) => account.roles.includes('coach') || account.roles.includes('admin');
