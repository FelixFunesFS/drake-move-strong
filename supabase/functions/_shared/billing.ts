import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { validatedAppOrigin } from './appOrigin.ts';
import { billingErrorResponse } from './billingErrors.ts';
export { corsHeaders, z };
export const environmentSchema = z.enum(['sandbox', 'live']);
export function database() {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('Account service unavailable');
  return createClient(url, key);
}
export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
export async function authenticatedUser(req: Request) {
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '');
  if (!token) throw new Error('Sign in to continue');
  const { data, error } = await database().auth.getUser(token);
  if (error || !data.user) throw new Error('Sign in to continue');
  return data.user;
}
export function returnOrigin(req: Request) {
  return validatedAppOrigin(req.headers.get('Origin'));
}
export function endpoint(handler: (req: Request) => Promise<Response>) {
  Deno.serve(async req => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    try { return await handler(req); }
    catch (error) {
      const failure = billingErrorResponse(error);
      console.error('Billing request failed:', failure.code, failure.error);
      return json({ error: failure.error, code: failure.code }, failure.status);
    }
  });
}