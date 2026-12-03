import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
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
  const origin = req.headers.get('Origin');
  if (!origin) throw new Error('Missing request origin');
  const hostname = new URL(origin).hostname;
  const preview = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--657753c6-fd88-4314-976e-6e827d7c1d60\.lovable\.app$/.test(hostname);
  if (!['localhost', '127.0.0.1', 'www.drake.fitness', 'drake.fitness', 'drake-move-strong.lovable.app', 'project--657753c6-fd88-4314-976e-6e827d7c1d60-dev.lovable.app'].includes(hostname) && !preview) throw new Error('Unrecognized app origin');
  return origin;
}
export function endpoint(handler: (req: Request) => Promise<Response>) {
  Deno.serve(async req => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    try { return await handler(req); }
    catch (error) {
      const message = error instanceof Error ? error.message : 'Request failed';
      console.error('Billing request failed:', message);
      return json({ error: message }, message === 'Sign in to continue' ? 401 : 400);
    }
  });
}