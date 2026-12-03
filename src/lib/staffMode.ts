export type StaffMode = 'coach' | 'owner';

export interface StaffSessionWindow {
  id: string;
  start_time: string;
  status?: string | null;
}

const SESSION_MODE_KEY = 'drake_staff_mode';
const GUIDE_DISMISSED_KEY = 'drake_staff_guide_dismissed';

const BEFORE_START_MS = 30 * 60_000;
const AFTER_START_MS = 60 * 60_000;

/**
 * Returns the active/imminent session if its start time is within [-60 min, +30 min] of now.
 * Pure function so it can be unit-tested deterministically.
 */
export function findActiveClassSession(
  sessions: StaffSessionWindow[],
  nowMs: number = Date.now(),
): StaffSessionWindow | null {
  for (const session of sessions) {
    if (session.status === 'cancelled') continue;
    const startMs = Date.parse(session.start_time);
    if (Number.isNaN(startMs)) continue;
    if (startMs >= nowMs - AFTER_START_MS && startMs <= nowMs + BEFORE_START_MS) {
      return session;
    }
  }
  return null;
}

/**
 * Resolves the default staff mode for a signed-in staff user.
 * Presentation only: permissions are always enforced by database roles.
 */
export function resolveDefaultStaffMode(params: {
  isAdmin: boolean;
  isCoach: boolean;
  sessions: StaffSessionWindow[];
  nowMs?: number;
}): { mode: StaffMode; activeClassId: string | null } {
  const { isAdmin, isCoach, sessions, nowMs = Date.now() } = params;
  const active = findActiveClassSession(sessions, nowMs);

  if (!isAdmin) {
    return { mode: 'coach', activeClassId: active?.id ?? null };
  }
  if (active) {
    return { mode: 'coach', activeClassId: active.id };
  }
  if (isCoach) {
    return { mode: 'owner', activeClassId: null };
  }
  return { mode: 'owner', activeClassId: null };
}

export function staffHomePath(mode: StaffMode, activeClassId?: string | null): string {
  if (mode === 'coach') {
    return activeClassId ? `/coach/classes?active=${activeClassId}` : '/coach/dashboard';
  }
  return '/admin/dashboard';
}

export function getStoredStaffMode(): StaffMode | null {
  try {
    const val = sessionStorage.getItem(SESSION_MODE_KEY);
    return val === 'coach' || val === 'owner' ? val : null;
  } catch {
    return null;
  }
}

export function setStoredStaffMode(mode: StaffMode): void {
  try {
    sessionStorage.setItem(SESSION_MODE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export function getStaffGuideDismissed(): boolean {
  try {
    return localStorage.getItem(GUIDE_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setStaffGuideDismissed(dismissed: boolean): void {
  try {
    if (dismissed) localStorage.setItem(GUIDE_DISMISSED_KEY, '1');
    else localStorage.removeItem(GUIDE_DISMISSED_KEY);
  } catch {
    // ignore storage errors
  }
}