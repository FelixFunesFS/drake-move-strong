import type {} from "../_shared/ai-gateway/models.d.ts";
import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  streamResponse,
} from "npm:@lovable.dev/ai-gateway";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { DRAFT_SCHEMA, buildSystemPrompt, validateAiDraft, type AiDraft } from "./draftPolicy.ts";

const RequestSchema = z.object({
  prompt: z.string().trim().min(3, "Describe the workout in at least a few words.").max(1500, "Keep the description under 1,500 characters."),
  studioMovements: z.array(z.string().max(80)).max(200).optional(),
});

// Simple per-user rate limit: 10 drafts per 5 minutes.
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT = 10;
const userBuckets = new Map<string, number[]>();

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const recent = (userBuckets.get(userId) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    userBuckets.set(userId, recent);
    return false;
  }
  recent.push(now);
  userBuckets.set(userId, recent);
  return true;
}

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return jsonResponse({ error: "Sign in as a coach or owner to draft workouts." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return jsonResponse({ error: "Your session expired. Sign in again." }, 401);
  }

  const userId = userData.user.id;
  const [{ data: isAdmin }, { data: isCoach }] = await Promise.all([
    supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    supabase.rpc("has_role", { _user_id: userId, _role: "coach" }),
  ]);
  if (!isAdmin && !isCoach) {
    return jsonResponse({ error: "Only coaches and owners can use the AI workout drafter." }, 403);
  }

  if (!checkRateLimit(userId)) {
    return jsonResponse({ error: "You have drafted several workouts in a row. Wait a few minutes and try again." }, 429);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid request body." }, 400);
  }

  const parsed = RequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonResponse({ error: parsed.error.errors[0]?.message ?? "Invalid workout description." }, 400);
  }

  const studioList = (parsed.data.studioMovements ?? []).slice(0, 120);

  try {
    const stream = await streamResponse({
      model: "openai/gpt-6.1-sol",
      instructions: buildSystemPrompt(studioList),
      input: parsed.data.prompt,
      text: {
        format: {
          type: "json_schema",
          name: "workout_draft",
          strict: true,
          schema: DRAFT_SCHEMA,
        },
      },
    });

    let outputText = "";
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") {
        outputText += event.delta;
      }
    }

    if (!outputText.trim()) {
      return jsonResponse({ error: "No workout draft was returned. Try describing the movements and rounds again." }, 502);
    }

    let draft: AiDraft;
    try {
      draft = JSON.parse(outputText) as AiDraft;
    } catch {
      console.error("draft-workout returned malformed JSON");
      return jsonResponse({ error: "The AI returned an unreadable draft. Your text is still here; please try again." }, 502);
    }
    const draftIssues = validateAiDraft(draft);
    if (draftIssues.length > 0) {
      console.error("draft-workout returned an unsupported structure:", draftIssues);
      return jsonResponse({ error: "The AI returned a structure the studio cannot use. Your text is still here; please try again." }, 502);
    }
    return jsonResponse({ draft }, 200);
  } catch (err) {
    if (err instanceof PaymentRequiredError) {
      return jsonResponse({ error: "AI credits are exhausted. Add credits in workspace settings to continue drafting workouts." }, 402);
    }
    if (err instanceof RateLimitError) {
      return jsonResponse({ error: "The AI service is busy right now. Please wait a moment and try again." }, 429);
    }
    if (err instanceof GatewayError) {
      console.error("draft-workout gateway error:", err.code, err.httpStatus, err.ids);
      return jsonResponse({ error: "Could not draft the workout right now. Please try again." }, 502);
    }
    console.error("draft-workout unexpected error:", err);
    return jsonResponse({ error: "Could not draft the workout right now. Please try again." }, 500);
  }
});
