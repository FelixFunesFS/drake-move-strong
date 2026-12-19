// David opens his checklist from a private link. The key in that link is kept on his device and taken out of the
// address bar before anything else runs, so it never reaches page history, shared screenshots, analytics or ad pixels.
const STORE = 'df-owner-checklist-key';
const SHORT_LINK = /^\/c\/([A-Za-z0-9]{8,40})\/?$/;
export const OWNER_CHECKLIST_PATH = '/owner-checklist';

/** The private key carried by a short link (/c/<code>) or the original long link (?token=). */
export function keyFromLocation(pathname: string, search: string): string {
  const short = SHORT_LINK.exec(pathname)?.[1];
  if (short) return short;
  if ((pathname.replace(/\/+$/, '') || '/') !== OWNER_CHECKLIST_PATH) return '';
  return new URLSearchParams(search).get('token') ?? '';
}

export function storedOwnerKey(): string {
  try { return window.localStorage.getItem(STORE) ?? ''; } catch { return ''; }
}

/** Runs once before the app starts. The address is cleaned only when the key was safely kept, so a browser that
 * blocks storage still opens the checklist from the link itself. */
export function captureOwnerKey(): void {
  if (typeof window === 'undefined') return;
  const key = keyFromLocation(window.location.pathname, window.location.search);
  if (!key) return;
  try {
    window.localStorage.setItem(STORE, key);
    if (window.localStorage.getItem(STORE) !== key) return;
    window.history.replaceState(window.history.state, '', OWNER_CHECKLIST_PATH);
  } catch { /* storage unavailable: the link keeps working unmasked */ }
}
