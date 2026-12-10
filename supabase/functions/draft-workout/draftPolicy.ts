export interface AiDraftStep {
  name: string;
  mode: "sets" | "ladder" | "emom" | "time" | "open";
  sets: number | null;
  reps: string | null;
  ladder: string | null;
  roundMatrix: { name: string; reps: string[] }[] | null;
  repProgression: { start: number; step: number; unit: string } | null;
  loadSequence: string[] | null;
  parts: string[] | null;
  sides: "none" | "each";
  rounds: number | null;
  workSeconds: number | null;
  restSeconds: number | null;
  prepSeconds: number | null;
  switchSeconds: number | null;
  capSeconds: number | null;
  load: string | null;
  cues: string[];
  regression: string | null;
  stop: string | null;
}

export interface AiDraft {
  name: string;
  description: string;
  questions: string[];
  blocks: { kind: "primer" | "strength" | "capacity" | "reset" | "custom"; title: string; steps: AiDraftStep[] }[];
}

const nullableInteger = (minimum: number, maximum: number) => ({ type: ["integer", "null"], minimum, maximum });
const nullableString = (maxLength: number) => ({ type: ["string", "null"], maxLength });

/** Strict Responses JSON schema. Optional coaching values are explicit nulls, never omitted keys. */
export const DRAFT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["name", "description", "blocks", "questions"],
  properties: {
    name: { type: "string", minLength: 1, maxLength: 120 },
    description: { type: "string", maxLength: 1000 },
    questions: { type: "array", maxItems: 6, items: { type: "string", maxLength: 180 } },
    blocks: {
      type: "array", minItems: 1, maxItems: 12,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "title", "steps"],
        properties: {
          kind: { type: "string", enum: ["primer", "strength", "capacity", "reset", "custom"] },
          title: { type: "string", minLength: 1, maxLength: 60 },
          steps: {
            type: "array", minItems: 1, maxItems: 30,
            items: {
              type: "object",
              additionalProperties: false,
              required: [
                "name", "mode", "sets", "reps", "ladder", "roundMatrix", "repProgression",
                "loadSequence", "parts", "sides", "rounds", "workSeconds", "restSeconds",
                "prepSeconds", "switchSeconds", "capSeconds", "load", "cues", "regression", "stop",
              ],
              properties: {
                name: { type: "string", minLength: 1, maxLength: 80 },
                mode: { type: "string", enum: ["sets", "ladder", "emom", "time", "open"] },
                sets: nullableInteger(1, 50),
                reps: nullableString(40),
                ladder: nullableString(40),
                roundMatrix: {
                  type: ["array", "null"], minItems: 1, maxItems: 6,
                  items: {
                    type: "object", additionalProperties: false, required: ["name", "reps"],
                    properties: {
                      name: { type: "string", minLength: 1, maxLength: 40 },
                      reps: { type: "array", minItems: 1, maxItems: 10, items: { type: "string", minLength: 1, maxLength: 12 } },
                    },
                  },
                },
                repProgression: {
                  type: ["object", "null"], additionalProperties: false, required: ["start", "step", "unit"],
                  properties: {
                    start: { type: "integer", minimum: 1, maximum: 99 },
                    step: { type: "integer", minimum: -50, maximum: 50 },
                    unit: { type: "string", minLength: 1, maxLength: 24 },
                  },
                },
                loadSequence: { type: ["array", "null"], maxItems: 100, items: { type: "string", maxLength: 60 } },
                parts: { type: ["array", "null"], maxItems: 6, items: { type: "string", minLength: 1, maxLength: 40 } },
                sides: { type: "string", enum: ["none", "each"] },
                rounds: nullableInteger(1, 100),
                workSeconds: nullableInteger(0, 3600),
                restSeconds: nullableInteger(0, 3600),
                prepSeconds: nullableInteger(0, 120),
                switchSeconds: nullableInteger(0, 120),
                capSeconds: nullableInteger(0, 7200),
                load: nullableString(60),
                cues: { type: "array", maxItems: 4, items: { type: "string", maxLength: 80 } },
                regression: nullableString(80),
                stop: nullableString(80),
              },
            },
          },
        },
      },
    },
  },
} as const;

export function buildSystemPrompt(studioMovements: string[]): string {
  const library = studioMovements.length
    ? studioMovements.join(", ")
    : "Kettlebell Swing, Goblet Squat, Turkish Get-Up, Kettlebell Clean & Press, Front Squat, Step-Up, Carry";
  return [
    "You are a strength and kettlebell coach assistant for Drake Fitness in Charleston, SC.",
    "Convert the coach's plain-English request into structured blocks and steps. Use the studio's exact movement names when they match: " + library,
    "Choose the structure before choosing wording. Never hide a round schedule, progression or load sequence inside reps, cues, regression or stop.",
    "The coach may paste Google Slides text: studio shorthand, one movement per line and rep tables whose columns are movements and rows are rounds. Read it faithfully, keep their numbers, and never invent movements.",
    "Drake shorthand: 2H = two-hand swing; H2H = hand-to-hand swing; LH/RH = left/right hand; 2HR or (10) after a movement = reps per round; 5LR or L+R or 'each' = per side (sides='each'); DBL = double kettlebell; PDTT = press-down/tall-tall transition (keep as written); OS = original strength; '+' joins a complex; 'x 10' = reps; '/' separates sides or options. Keep unknown abbreviations exactly as written rather than guessing.",
    "Slide layout: a 'Movement Prep' or 'Warmup' list becomes a primer block of simple steps (mode='sets', sets=1). Only create the blocks the pasted text contains; do not add empty or filler blocks.",
    "Structures:",
    "- Multi-movement round table: whenever two or more movements have their own targets per round, use mode='ladder' and roundMatrix. This includes ascending, descending, pyramid and back-up circuits, whether or not the coach calls it a complex. Put each movement in its own row and each round target in reps, in order. Set ladder=null and parts=null. Example: [{name:'Kettlebell Swing',reps:['10','9','10']},{name:'Goblet Squat',reps:['2','1','2']}].",
    "- Complex flow: for an unbroken chain with the same prescription each set, use parts in performance order, for example ['2 cleans','1 press','3 front squats']. If each movement's reps change by round, use roundMatrix instead of parts.",
    "- Single-movement ladder/pyramid: use mode='ladder', ladder='2, 4, 6, 4, 2', roundMatrix=null. For a weight pyramid keep reps concrete (for example '5, 5, 5') and use loadSequence for the changing loads.",
    "- Sets: use mode='sets' with sets and reps for ordinary sets; parts may describe a complex.",
    "- EMOM: use mode='emom', rounds equal to the number of intervals and workSeconds=60 unless another interval is explicit. For fixed work use reps and repProgression=null. For increasing/decreasing reps use repProgression={start,step,unit}; use a negative step to descend and set reps=null. Never write minute-by-minute targets into reps.",
    "- Timed intervals: use mode='time' with workSeconds, restSeconds and rounds. Open stopwatch: use mode='open', with capSeconds only when requested.",
    "Pacing and coaching details:",
    "- Self-paced or a stated time cap: set capSeconds to the total seconds on a sets/ladder/open step. Coach-led rounds with no stated cap: capSeconds=null. Do not put capSeconds on emom/time steps.",
    "- loadSequence lists the load for each rung, table round or EMOM interval; load is general group guidance and the fallback for missing entries. For an explicit load pyramid, provide one load per rung/round.",
    "- prepSeconds is a short get-ready countdown (normally 10 seconds for EMOM when appropriate); switchSeconds is the transition between sides. Otherwise use null.",
    "- stop is a technical stop criterion such as bell speed or position changing. regression is an easier option. cues contains at most 3 short physical reminders, never procedural table instructions such as 'complete each round in order' or 'use your current column'.",
    "- For a single-arm/leg movement such as Turkish Get-Up, one-arm swing, unilateral press or lunge, set sides='each' when the whole step is one-side-at-a-time. In a mixed round table, keep sides='none' and put '/side' in that movement's cell targets when requested.",
    "- For a full class/session request, default to four blocks in this order: Reset & Primer (primer), Skill & Strength (strength), Ballistics & Capacity (capacity), Down-Regulation (reset). For a single block or exercise request, do not add unrelated blocks.",
    "Quality and safety:",
    "- Do not invent duplicate movements within a step or block. Use each matrix movement once and each complex part once unless the coach explicitly asks for a repeated movement.",
    "- Limits: at most 6 movements and 10 rounds in a table, 6 complex parts, 10 single-movement rungs. All table rows must have the same number of rounds. Every progression target must stay between 1 and 99.",
    "- If key numbers are missing, choose conservative studio defaults and list short review questions. If the request uses a structure the schema cannot represent, preserve the closest supported structure and clearly flag the difference in questions; never pretend it is represented exactly.",
  ].join("\n");
}

/** Semantic guards that JSON Schema cannot express. Return details for logs; clients receive a safe generic error. */
export function validateAiDraft(draft: AiDraft): string[] {
  const issues: string[] = [];
  draft.blocks.forEach((block, blockIndex) => {
    block.steps.forEach((step, stepIndex) => {
      const at = `block ${blockIndex + 1}, step ${stepIndex + 1}`;
      const matrix = step.roundMatrix;
      if (matrix) {
        if (step.mode !== "ladder") issues.push(`${at}: roundMatrix requires ladder mode`);
        if (step.ladder !== null) issues.push(`${at}: roundMatrix and ladder are mutually exclusive`);
        if (step.parts !== null) issues.push(`${at}: a changing-round table cannot also be a fixed complex`);
        const rounds = matrix[0]?.reps.length ?? 0;
        if (matrix.some(row => row.reps.length !== rounds)) issues.push(`${at}: matrix rows have different round counts`);
        const names = matrix.map(row => row.name.trim().toLowerCase());
        if (new Set(names).size !== names.length) issues.push(`${at}: matrix contains a duplicate movement`);
      }
      if (step.mode === "ladder" && !matrix && (!step.ladder || !/^\s*\d{1,2}(\s*,\s*\d{1,2}){0,9}\s*$/.test(step.ladder))) {
        issues.push(`${at}: invalid single-movement ladder`);
      }
      if ((step.mode === "time" || step.mode === "emom") && !(step.workSeconds && step.workSeconds > 0)) {
        issues.push(`${at}: timed step needs workSeconds`);
      }
      if (step.repProgression) {
        if (step.mode !== "emom") issues.push(`${at}: repProgression requires emom mode`);
        if (step.repProgression.step === 0) issues.push(`${at}: repProgression cannot have zero change`);
        const last = step.repProgression.start + (Math.max(1, step.rounds ?? 1) - 1) * step.repProgression.step;
        if (Math.min(step.repProgression.start, last) < 1 || Math.max(step.repProgression.start, last) > 99) {
          issues.push(`${at}: repProgression leaves the 1–99 target range`);
        }
      }
      if (step.capSeconds !== null && !["sets", "ladder", "open"].includes(step.mode)) {
        issues.push(`${at}: capSeconds is not supported for this timer type`);
      }
    });
  });
  return issues;
}

/** Turn a one-row round table into a single-movement ladder, the structure the studio uses for one exercise. */
export function repairAiDraft(draft: AiDraft): AiDraft {
  for (const block of draft.blocks) {
    for (const step of block.steps) {
      const rows = step.roundMatrix;
      if (!rows || rows.length !== 1) continue;
      const nums = rows[0].reps.map(r => r.trim());
      step.roundMatrix = null;
      step.parts = null;
      if (nums.length > 0 && nums.length <= 10 && nums.every(r => /^\d{1,2}$/.test(r))) {
        step.mode = "ladder"; step.ladder = nums.join(", ");
      } else {
        step.mode = "sets"; step.ladder = null; step.sets = Math.max(1, nums.length); step.reps = (nums[0] ?? "").slice(0, 40) || null;
      }
      if (!step.name.trim()) step.name = rows[0].name;
    }
  }
  return draft;
}
