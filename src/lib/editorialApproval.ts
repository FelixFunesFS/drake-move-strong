import { supabase } from '@/integrations/supabase/client';

/** Calls the editorial service and surfaces its own plain-language message when it refuses. */
export async function callApproval<T>(body: Record<string, unknown>, fallback: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke('editorial-approval', { body });
  if (error && 'context' in error && error.context instanceof Response) {
    const detail = await error.context.json().catch(() => null);
    throw new Error(typeof detail?.error === 'string' ? detail.error : fallback);
  }
  if (error || data?.error) throw new Error(typeof data?.error === 'string' ? data.error : fallback);
  return data as T;
}
