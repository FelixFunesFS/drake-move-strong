import type {} from '../_shared/ai-gateway/models.d.ts';
import { streamResponse } from 'npm:@lovable.dev/ai-gateway';
import { z } from 'npm:zod@3';
import { EDITORIAL_ANGLES } from '../_shared/editorialPolicy.ts';
import { EDITORIAL_PITCHER, pitchIssues } from '../_shared/editorialVoice.ts';

export const pitchRequest = z.object({
  action: z.literal('pitch'), note: z.string().max(1000).optional(), publishOn: z.string().date().optional(),
  ideas: z.array(z.object({ topic: z.string().min(8).max(500), angle: z.enum(EDITORIAL_ANGLES), promised: z.boolean() })).length(3),
});
const pitchResult = z.object({ pitches: z.array(z.object({ title: z.string().min(5).max(120), subject: z.string().min(3).max(90), hook: z.string().min(20).max(500) })).length(3), tasteNote: z.string().max(300) });
const text = { type: 'string' } as const;
const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['pitches', 'tasteNote'],
  properties: { tasteNote: text, pitches: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['title', 'subject', 'hook'], properties: { title: text, subject: text, hook: text } } } },
};
const MIN_ROUNDS_FOR_TASTE = 3;

/** Three short pitches; one correction pass when the checks find something. Null when the response is unusable. */
export async function writePitches(input: z.infer<typeof pitchRequest>, studioContext: { taste: { rounds: number } }) {
  const ask = async (extra: Record<string, unknown> = {}) => {
    const stream = await streamResponse({
      model: 'openai/gpt-6.1-sol', instructions: EDITORIAL_PITCHER,
      input: JSON.stringify({ ideas: input.ideas, note: input.note ?? '', studioContext, ...extra }),
      text: { format: { type: 'json_schema', name: 'edition_pitches', strict: true, schema: SCHEMA } },
    });
    let output = '';
    for await (const event of stream) if (event.type === 'response.output_text.delta') output += event.delta;
    try { const parsed = pitchResult.safeParse(JSON.parse(output)); return parsed.success ? parsed.data : null; } catch { return null; }
  };
  const first = await ask();
  if (!first) return null;
  const issues = first.pitches.flatMap((pitch, index) => pitchIssues(pitch).map(issue => `Pitch ${index + 1}: ${issue}`));
  const result = issues.length ? await ask({ previousAttempt: first, fixTheseIssues: issues }) ?? first : first;
  return {
    pitches: result.pitches.map((pitch, index) => ({ ...input.ideas[index], ...pitch })),
    tasteNote: studioContext.taste.rounds >= MIN_ROUNDS_FOR_TASTE ? result.tasteNote : '',
  };
}
