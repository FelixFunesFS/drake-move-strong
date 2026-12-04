import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { withTimeout } from '@/lib/withTimeout';

export async function billingRequest<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await withTimeout(supabase.functions.invoke(name, { body }));
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const details = await error.context.text();
      try { const parsed = JSON.parse(details); throw new Error(parsed.error || details); }
      catch (cause) { if (cause instanceof SyntaxError) throw new Error(details); throw cause; }
    }
    throw error;
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}