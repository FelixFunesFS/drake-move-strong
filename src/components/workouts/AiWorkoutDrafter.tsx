import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { Sparkles, Plus, Replace, X, AlertTriangle, Check } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  type ProgramBlock,
  type ProgramContent,
  type ProgramStep,
  type RoundMatrixRow,
  dedupeMovements,
  doseLabel,
  newId,
  parseProgram,
  stepMatrix,
  stepParts,
  validateProgram,
} from '@/lib/workoutProgram';
import { toast } from 'sonner';

interface DraftPayload {
  name?: string;
  description?: string;
  blocks?: unknown[];
  questions?: string[];
}

/** Offered under the box and used only when the coach asks for it, so it never passes for something they typed. */
const AI_PROMPT_EXAMPLE = 'Descending circuit with a 10 minute cap: swings 10/8/6, step-ups 10/8/6, squats 5/3/1, plus a warm-up and a cool-down.';

interface AiWorkoutDrafterProps {
  existing: ProgramContent;
  studioMovements?: string[];
  onApply: (next: { content: ProgramContent; name?: string; description?: string }, mode: 'add' | 'replace') => void;
}

function DraftMatrixTable({ matrix, start = 0, count }: { matrix: RoundMatrixRow[]; start?: number; count: number }) {
  const columns = Array.from({ length: count }, (_, index) => start + index);
  return (
    <table className="w-full table-fixed border-collapse text-center text-xs">
      <caption className="sr-only">Movement targets for rounds {start + 1} through {start + columns.length}</caption>
      <thead>
        <tr className="bg-muted/60 text-muted-foreground">
          <th scope="col" className="w-[38%] px-2 py-1.5 text-left font-medium">Movement</th>
          {columns.map(index => <th key={index} scope="col" className="px-1 py-1.5 font-medium">R{index + 1}</th>)}
        </tr>
      </thead>
      <tbody>
        {matrix.map((row, rowIndex) => (
          <tr key={`${row.name}-${rowIndex}`} className="border-t border-border/60 odd:bg-muted/25">
            <th scope="row" className="px-2 py-1.5 text-left font-medium text-foreground">{row.name}</th>
            {columns.map(index => <td key={index} className="whitespace-nowrap px-1 py-1.5 font-semibold text-foreground">{row.reps[index]}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The real structure the builder will receive, including every table cell rather than a text-only summary. */
function DraftStepPreview({ step }: { step: ProgramStep }) {
  const matrix = stepMatrix(step);
  const parts = stepParts(step);
  const rounds = matrix?.[0]?.reps.length ?? 0;
  return (
    <li className="space-y-2 border-t border-border/70 pt-2 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium text-foreground">{step.name}</span>
        <span className="text-xs text-muted-foreground">{doseLabel(step)}</span>
      </div>
      {parts.length > 0 && <p className="text-xs text-muted-foreground">{parts.join(' → ')}</p>}
      {matrix && (
        <>
          <div className="hidden overflow-x-auto rounded-md border border-border sm:block">
            <DraftMatrixTable matrix={matrix} count={rounds} />
          </div>
          <div className="space-y-2 sm:hidden">
            {Array.from({ length: Math.ceil(rounds / 3) }, (_, index) => (
              <div key={index} className="overflow-hidden rounded-md border border-border">
                <DraftMatrixTable matrix={matrix} start={index * 3} count={Math.min(3, rounds - index * 3)} />
              </div>
            ))}
          </div>
        </>
      )}
      {(step.regression || step.stop) && (
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          {step.regression && <span className="mr-2">Easier: {step.regression}</span>}
          {step.stop && <span>Stop: {step.stop}</span>}
        </p>
      )}
    </li>
  );
}

const AI_REVISE_EXAMPLE = 'Turn the EMOM into a self-paced 10-8-6-4-2 pyramid with a 12 min cap.';

export function AiWorkoutDrafter({ existing, studioMovements = [], onApply }: AiWorkoutDrafterProps) {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rawDraft, setRawDraft] = useState<{
    name: string;
    description: string;
    content: ProgramContent;
    questions: string[];
    revision?: boolean;
  } | null>(null);
  const [keptSkippedIds, setKeptSkippedIds] = useState<Set<string>>(new Set());
  const [intent, setIntent] = useState<'change' | 'new'>('new');

  const hasExistingSteps = useMemo(
    () => existing.blocks.some(block => block.steps.length > 0),
    [existing],
  );
  // Revising sends the current workout so the AI can change formats without the coach re-typing every movement.
  const revising = hasExistingSteps && intent === 'change';

  const previewAdd = useMemo(() => {
    if (!rawDraft) return null;
    return dedupeMovements(rawDraft.content, { existing, studioNames: studioMovements, mode: 'add' });
  }, [rawDraft, existing, studioMovements]);

  const previewReplace = useMemo(() => {
    if (!rawDraft) return null;
    return dedupeMovements(rawDraft.content, { studioNames: studioMovements, mode: 'replace' });
  }, [rawDraft, studioMovements]);

  const handleDraft = async () => {
    const trimmed = prompt.trim();
    if (trimmed.length < 3) {
      setError('Describe the workout in a few words first.');
      return;
    }
    setLoading(true);
    setError(null);
    setKeptSkippedIds(new Set());
    try {
      const { data, error: fnError } = await supabase.functions.invoke('draft-workout', {
        body: { prompt: trimmed, studioMovements: studioMovements.slice(0, 120), ...(revising ? { current: existing } : {}) },
      });
      if (fnError) {
        // The gateway hides the function's friendly message inside the response body.
        let body: { error?: string } | null = null;
        try { body = await (fnError as { context?: Response }).context?.json(); } catch { /* not JSON */ }
        const msg = body?.error || (data as { error?: string } | null)?.error || 'Could not draft the workout right now. Your text is still here; please try again.';
        setError(msg);
        return;
      }
      const payload = (data as { draft?: DraftPayload; error?: string } | null);
      if (payload?.error || !payload?.draft) {
        setError(payload?.error || 'No workout draft was returned.');
        return;
      }
      const parsed = parseProgram({ blocks: payload.draft.blocks ?? [] });
      setRawDraft({
        revision: revising,
        name: typeof payload.draft.name === 'string' ? payload.draft.name.trim() : '',
        description: typeof payload.draft.description === 'string' ? payload.draft.description.trim() : '',
        content: parsed,
        questions: Array.isArray(payload.draft.questions) ? payload.draft.questions.filter((q): q is string => typeof q === 'string' && q.trim().length > 0) : [],
      });
    } catch {
      setError('Could not reach the workout drafter. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const toggleKeepSkipped = (stepId: string) => {
    setKeptSkippedIds(prev => {
      const next = new Set(prev);
      if (next.has(stepId)) next.delete(stepId);
      else next.add(stepId);
      return next;
    });
  };

  const accept = (mode: 'add' | 'replace') => {
    if (!rawDraft || !previewAdd || !previewReplace) return;
    if (mode === 'replace') {
      onApply(
        rawDraft.revision
          ? { content: previewReplace.program }
          : { content: previewReplace.program, name: rawDraft.name || undefined, description: rawDraft.description || undefined },
        'replace',
      );
      toast.success(rawDraft.revision ? 'Changes applied. Review and publish when ready.' : 'Draft replaced. Review and publish when ready.');
    } else {
      const mergedBlocks: ProgramBlock[] = existing.blocks.map(b => ({ ...b, steps: [...b.steps] }));
      const addBlock = (block: ProgramBlock) => {
        const match = mergedBlocks.find(b => b.kind === block.kind && b.title.toLowerCase() === block.title.toLowerCase());
        if (match) match.steps.push(...block.steps);
        else mergedBlocks.push({ ...block, id: newId(), steps: [...block.steps] });
      };
      for (const block of previewAdd.program.blocks) addBlock(block);
      for (const skipped of previewAdd.skippedSteps) {
        if (!keptSkippedIds.has(skipped.step.id)) continue;
        addBlock({ id: newId(), kind: skipped.blockKind, title: skipped.blockTitle, steps: [skipped.step] });
      }
      onApply({ content: { blocks: mergedBlocks } }, 'add');
      toast.success('Steps added to your draft.');
    }
    setRawDraft(null);
    setPrompt('');
    setKeptSkippedIds(new Set());
  };

  const issues = previewReplace ? validateProgram(previewReplace.program) : [];

  return (
    <Card className="shadow-card">
      <CardContent className="space-y-4 p-5">
        <div className="space-y-1.5">
          <Label htmlFor="ai-workout-prompt" className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            {revising ? 'Tell AI what to change' : 'Describe the workout'}
          </Label>
          {hasExistingSteps && (
            <div role="radiogroup" aria-label="What should AI do?" className="inline-flex rounded-full bg-muted p-1 text-xs font-semibold">
              {([['change', 'Change this workout'], ['new', 'Add something new']] as const).map(([value, label]) => (
                <button key={value} type="button" role="radio" aria-checked={intent === value} disabled={loading}
                  onClick={() => { setIntent(value); setRawDraft(null); }}
                  className={cn('min-h-9 rounded-full px-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', intent === value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
                  {label}
                </button>
              ))}
            </div>
          )}
          <Textarea
            id="ai-workout-prompt"
            value={prompt}
            onChange={e => { setPrompt(e.target.value); if (error) setError(null); }}
            rows={2}
            maxLength={4000}
            placeholder="Describe the session in your own words"
            aria-describedby="ai-workout-example"
            disabled={loading}
          />
          <p id="ai-workout-example" className="text-xs text-muted-foreground">
            {revising ? <>For example: {AI_REVISE_EXAMPLE}{' '}</> : <>For example: {AI_PROMPT_EXAMPLE}{' '}</>}
            {!prompt.trim() && !revising && <button type="button" disabled={loading} onClick={() => setPrompt(AI_PROMPT_EXAMPLE)} className="rounded font-medium text-link underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Use this example</button>}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-xs text-muted-foreground">Drafts stay unpublished until you review and publish.</p>
            <Button loading={loading} loadingText="Drafting…" type="button" onClick={() => void handleDraft()} disabled={loading || prompt.trim().length < 3} className="h-10">
              <Sparkles className="mr-2 h-4 w-4" />
              {'Draft with AI'}
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">{error}</p>
          )}
        </div>

        {rawDraft && previewAdd && previewReplace && (
          <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Draft preview</p>
                {rawDraft.name && <p className="font-heading text-base font-semibold">{rawDraft.name}</p>}
              </div>
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label="Discard preview" onClick={() => setRawDraft(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {rawDraft.questions.length > 0 && (
              <div className="rounded-md border border-border bg-background p-3 text-xs space-y-1">
                <p className="font-semibold text-foreground">Double-check these details:</p>
                <ul className="list-disc pl-4 text-muted-foreground space-y-0.5">
                  {rawDraft.questions.map((q, i) => <li key={i}>{q}</li>)}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              {previewReplace.program.blocks.map(block => (
                <div key={block.id} className="rounded-md border border-border bg-background p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{block.title}</p>
                  <ul className="mt-1.5 space-y-1 text-sm">
                    {block.steps.map(step => <DraftStepPreview key={step.id} step={step} />)}
                  </ul>
                </div>
              ))}
            </div>

            {hasExistingSteps && previewAdd.skippedSteps.length > 0 && (
              <div className="rounded-md border border-border bg-background p-3 space-y-2">
                <p className="text-xs font-semibold text-foreground">Already in this workout (skipped on Add):</p>
                <ul className="space-y-1.5 text-xs">
                  {previewAdd.skippedSteps.map(item => {
                    const kept = keptSkippedIds.has(item.step.id);
                    return (
                      <li key={item.step.id} className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">
                          <strong className="text-foreground">{item.step.name}</strong> — in {item.existingLocation}
                        </span>
                        <Button type="button" variant={kept ? 'default' : 'outline'} size="sm" className="h-7 px-2 text-xs" onClick={() => toggleKeepSkipped(item.step.id)}>
                          {kept ? <><Check className="mr-1 h-3 w-3" />Keeping</> : 'Keep anyway'}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {issues.length > 0 && (
              <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-2.5 text-xs text-destructive">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{issues[0].message} You can edit it after accepting.</span>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              {rawDraft.revision ? (
                <Button type="button" onClick={() => accept('replace')} className="h-10">
                  <Check className="mr-1.5 h-4 w-4" />Apply changes
                </Button>
              ) : hasExistingSteps && (
                <Button type="button" onClick={() => accept('add')} className="h-10">
                  <Plus className="mr-1.5 h-4 w-4" />Add to workout
                </Button>
              )}
              {!rawDraft.revision && (
                <Button type="button" variant={hasExistingSteps ? 'outline' : 'default'} onClick={() => accept('replace')} className="h-10">
                  <Replace className="mr-1.5 h-4 w-4" />{hasExistingSteps ? 'Replace workout' : 'Use this workout'}
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}