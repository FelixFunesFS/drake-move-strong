export interface HybridSession {
  id: string; start_time: string; end_time: string; capacity: number; booked_count: number | null;
  coach_id: string | null; instructor_name?: string | null; status?: string | null;
  classes: { coach_id: string | null; is_online: boolean | null; class_types: { name: string } };
}
export interface HybridSlot<T extends HybridSession> { id: string; primary: T; sessions: T[]; title: string }
const className = (name: string) => name.toLowerCase().replace(/\b(zoom|online|in[ -]?studio|group fitness)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const coach = (session: HybridSession) => session.coach_id ?? session.classes.coach_id ?? session.instructor_name?.trim().toLowerCase();

/** Pair only an unambiguous Studio/Zoom match after the caller applies staff scope. */
export function groupHybridClasses<T extends HybridSession>(sessions: T[]): HybridSlot<T>[] {
  const buckets = new Map<string, T[]>();
  for (const session of sessions) {
    const identity = coach(session);
    const key = !identity || session.status === 'cancelled' || session.classes.is_online == null
      ? session.id
      : JSON.stringify([Date.parse(session.start_time), Date.parse(session.end_time), identity, className(session.classes.class_types.name)]);
    buckets.set(key, [...(buckets.get(key) ?? []), session]);
  }
  return [...buckets.values()].flatMap(bucket => {
    const studio = bucket.filter(s => s.classes.is_online === false);
    const zoom = bucket.filter(s => s.classes.is_online === true);
    const groups = studio.length === 1 && zoom.length === 1 && bucket.length === 2 ? [[studio[0], zoom[0]]] : bucket.map(s => [s]);
    return groups.map(group => ({ id: group[0].id, primary: group[0], sessions: group, title: group[0].classes.class_types.name }));
  }).sort((a, b) => Date.parse(a.primary.start_time) - Date.parse(b.primary.start_time) || a.id.localeCompare(b.id));
}

/** A live screen wins, then an existing plan, then Studio; never copy plans or history between sessions. */
export function slotWorkoutSession<T extends HybridSession>(slot: HybridSlot<T>, live: ReadonlyMap<string, unknown> | undefined, plans: ReadonlyMap<string, unknown> | undefined): T {
  return slot.sessions.find(s => live?.has(s.id)) ?? slot.sessions.find(s => plans?.has(s.id)) ?? slot.primary;
}
