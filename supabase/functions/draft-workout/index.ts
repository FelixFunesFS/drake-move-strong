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

const DRAFT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["name", "description", "blocks", "questions"],
  properties: {
    name: { type: "string" },
    description: { type: "string" },
    questions: {
      type: "array",
      items: { type: "string" },
    },
    blocks: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "title", "steps"],
        properties: {
          kind: { type: "string", enum: ["primer", "strength", "capacity", "reset", "custom"] },
          title: { type: "string" },
          steps: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: [
                "name", "mode", "sets", "reps", "ladder", "roundMatrix",
                "parts", "sides", "rounds", "workSeconds", "restSeconds",
                "capSeconds", "load", "cues",
              ],
              properties: {
                name: { type: "string" },
                mode: { type: "string", enum: ["sets", "ladder", "emom", "time", "open"] },
                sets: { type: ["integer", "null"] },
                reps: { type: ["string", "null"] },
                ladder: { type: ["string", "null"] },
                roundMatrix: {
                  type: ["array", "null"],
                  items: {
                    type: "object",
                    additionalProperties: false,
                    required: ["name", "reps"],
                    properties: {
                      name: { type: "string" },
                      reps: { type: "array", items: { type: "string" } },
                    },
                  },
                },
                parts: { type: ["array", "null"], items: { type: "string" } },
                sides: { type: "string", enum: ["none", "each"] },
                rounds: { type: ["integer", "null"] },
                workSeconds: { type: ["integer", "null"] },
                restSeconds: { type: ["integer", "null"] },
                capSeconds: { type: ["integer", "null"] },
                load: { type: ["string", "null"] },
                cues: { type: "array", items: { type: "string" } },
              },
            },
          },
        },
      },
    },
  },
} as const;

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
  const systemPrompt = [
    "You are a strength and kettlebell coach assistant for Drake Fitness in Charleston, SC.",
    "Convert the coach's plain-English workout description into structured blocks and steps.",
    "Rules:",
    "- Use the studio's movement names when they match: " + (studioList.length ? studioList.join(", ") : "Kettlebell Swing, Goblet Squat, Turkish Get-Up, Kettlebell Clean & Press, Front Squat, Step-Up, Carry"),
    "- Never repeat the same movement twice inside one step or block.",
    "- Choose the right mode:",
    "  * 'sets' for standard sets x reps (set sets, reps, optional restSeconds, optional parts for a complex).",
    "  * 'ladder' for single-movement ladders/pyramids (set ladder like '2, 4, 6, 4, 2') OR multi-movement descending/ascending rounds (set roundMatrix where every row has the same number of round reps, e.g. [{name:'Kettlebell Swing', reps:['10','8','6']}]). Add capSeconds for self-paced work.",
    "  * 'emom' for every-minute-on-the-minute (set rounds and workSeconds=60, plus reps).",
    "  * 'time' for timed work/rest intervals (set workSeconds >= 1, rounds, restSeconds).",
    "  * 'open' for untimed/open stopwatch work (optional capSeconds).",
    "- Keep cues short and physical (max 3 cues per step, under 70 chars each). Never include procedural table instructions.",
    "- If the description is missing key numbers (reps, rounds, or time), fill sensible studio defaults AND list short questions in `questions` so the coach knows what to review.",
  ].join("\n");

  try {
    const stream = await streamResponse({
      model: "openai/gpt-6.1-sol",
      instructions: systemPrompt,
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

    const draft = JSON.parse(outputText);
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