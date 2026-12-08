import type { WorkoutTemplate } from '@/hooks/useWorkouts';
import { MODE_LABELS } from '@/lib/workoutProgram';

type SearchableWorkout = Pick<WorkoutTemplate, 'name' | 'description' | 'classType' | 'author' | 'focus' | 'level' | 'coachNotes' | 'content'>;
/** All query words must occur in the workout; structured movement/cue fields stay searchable. */
export function matchesWorkoutSearch(item: SearchableWorkout, query: string) {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [item.name, item.description, item.classType, item.author, item.focus, item.level?.replace(/_/g, ' '), item.coachNotes,
    ...item.content.blocks.flatMap(block => [block.title, ...block.steps.flatMap(step => [step.name, MODE_LABELS[step.mode].label, step.reps, step.load, step.regression, step.stop, ...step.cues, ...(step.parts ?? []), ...(step.roundMatrix ?? []).map(row => row.name)])]),
  ].filter(Boolean).join(' ').toLocaleLowerCase();
  return words.every(word => text.includes(word));
}
