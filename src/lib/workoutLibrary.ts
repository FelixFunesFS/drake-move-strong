import type { WorkoutTemplate } from '@/hooks/useWorkouts';

export const LENGTH_FILTERS = {
  short: { label: 'Up to 30 min', min: 0, max: 30 },
  medium: { label: '31 to 45 min', min: 31, max: 45 },
  long: { label: '46 to 60 min', min: 46, max: 60 },
  extended: { label: 'Over 60 min', min: 61, max: Infinity },
} as const;

export interface LibraryFilters { term: string; focus: string; level: string; classType: string; length: string }
type Item = Pick<WorkoutTemplate, 'name' | 'description' | 'classType' | 'focus' | 'level' | 'minutes'>;

export const hasFilters = (filters: LibraryFilters) =>
  Boolean(filters.term.trim()) || [filters.focus, filters.level, filters.classType, filters.length].some(value => value !== 'all');

export function matchesFilters(item: Item, filters: LibraryFilters) {
  const term = filters.term.trim().toLowerCase();
  const range = LENGTH_FILTERS[filters.length as keyof typeof LENGTH_FILTERS];
  return (filters.focus === 'all' || item.focus === filters.focus)
    && (filters.level === 'all' || item.level === filters.level)
    && (filters.classType === 'all' || item.classType === filters.classType)
    && (!range || (item.minutes != null && item.minutes >= range.min && item.minutes <= range.max))
    && (!term || [item.name, item.description, item.classType].some(value => value?.toLowerCase().includes(term)));
}

/** The studio library as collections: one group per class type, workouts for any class last. */
export function groupByClassType<T extends Pick<WorkoutTemplate, 'classType'>>(items: T[]) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = item.classType?.trim() ?? '';
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))
    .map(([key, list]) => ({ label: key || 'Any class', items: list }));
}
