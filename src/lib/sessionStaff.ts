import { studioDateKey } from '@/lib/studioTime';
export interface StaffedSession { coach_id: string | null; classes: { coach_id: string | null } }

/**
 * A coach runs a session assigned to them directly (a substitute) or through its recurring class; admins run every session.
 * The database applies the same rule in `can_run_class`.
 */
export const runsSession = (session: StaffedSession, userId: string | undefined, isAdmin: boolean) =>
  isAdmin || (Boolean(userId) && (session.coach_id === userId || session.classes.coach_id === userId));

/** Opens a class's roster on its own day in the staff class list. */
export const rosterPath = (scheduleId: string, start: string) => `/coach/classes?date=${studioDateKey(start)}&active=${scheduleId}`;
