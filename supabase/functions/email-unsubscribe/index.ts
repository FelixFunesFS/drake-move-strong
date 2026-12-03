// Public endpoint behind the unsubscribe link in every reminder and marketing email. The caller is identified only by
// the private token in the link; it can change that member's email switches and returns nothing but a masked address.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const tokenSchema = z.string().uuid();
const scopeSchema = z.enum(["check", "marketing", "all", "resubscribe"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = new URL(req.url);
  let token: unknown = url.searchParams.get("token");
  let scope: unknown = "check";
  if (req.method === "POST") {
    if ((req.headers.get("content-type") ?? "").includes("application/json")) {
      const body = await req.json().catch(() => ({}));
      token = body.token ?? token;
      scope = body.scope ?? "marketing";
    } else {
      // Mail apps post "List-Unsubscribe=One-Click" to the link from the email header.
      scope = "marketing";
    }
  }
  const parsedToken = tokenSchema.safeParse(token);
  const parsedScope = scopeSchema.safeParse(scope);
  if (!parsedToken.success || !parsedScope.success) return json({ error: "This unsubscribe link is not valid." }, 400);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json({ error: "Service unavailable" }, 500);
  const { data, error } = await createClient(supabaseUrl, serviceKey).rpc("apply_unsubscribe", { _token: parsedToken.data, _scope: parsedScope.data });
  if (error) { console.error("Unsubscribe failed:", error.message); return json({ error: "We could not update your preferences. Please try again." }, 500); }
  if (!data) return json({ error: "This unsubscribe link is not valid." }, 404);
  return json({ email: data, scope: parsedScope.data });
});
