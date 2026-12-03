/** First-touch sign-up source (ad or landing page), kept on the device until the visitor creates an account. */
const KEY = 'drake_signup_source';
const FIELDS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'] as const;

export function captureAttribution() {
  try {
    if (localStorage.getItem(KEY)) return;
    const params = new URLSearchParams(window.location.search);
    const source: Record<string, string> = { landing_path: window.location.pathname.slice(0, 300) };
    for (const field of FIELDS) { const value = params.get(field); if (value) source[field] = value.slice(0, 120); }
    if (document.referrer && !document.referrer.includes(window.location.host)) source.referrer = document.referrer.slice(0, 300);
    localStorage.setItem(KEY, JSON.stringify(source));
  } catch { /* storage unavailable: attribution is optional */ }
}

export function readAttribution(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; }
}
