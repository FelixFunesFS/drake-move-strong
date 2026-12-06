const DESTINATION_KEY = 'drake:auth-destination';

/** Only local app paths are destinations; storage never grants access. */
export function safeAuthDestination(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\s]/.test(value) || Array.from(value).some(char => char.charCodeAt(0) < 32)) return null;
  try {
    const url = new URL(value, 'https://app.invalid');
    if (url.origin !== 'https://app.invalid' || /^\/auth(?:\/|$)/.test(url.pathname)) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return null; }
}

export function rememberAuthDestination(value: string): void {
  const path = safeAuthDestination(value);
  if (!path) return;
  try { sessionStorage.setItem(DESTINATION_KEY, path); } catch { /* The router state remains a fallback. */ }
}

export function readAuthDestination(): string | null {
  try { return safeAuthDestination(sessionStorage.getItem(DESTINATION_KEY)); } catch { return null; }
}

export function clearAuthDestination(): void {
  try { sessionStorage.removeItem(DESTINATION_KEY); } catch { /* Storage can be disabled. */ }
}

export type PortalRole = 'admin' | 'coach' | 'front_desk' | 'member';
export function portalAccess(loading: boolean, signedIn: boolean, role: PortalRole | null, required?: PortalRole[]): 'wait' | 'sign-in' | 'denied' | 'allowed' {
  if (loading) return 'wait';
  if (!signedIn) return 'sign-in';
  if (required?.length && (!role || !required.includes(role))) return 'denied';
  return 'allowed';
}