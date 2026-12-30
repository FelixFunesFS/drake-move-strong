import { emailButton, htmlEscape } from '../_shared/emailDesign.ts';
import type { EditorialDraft } from '../_shared/editorialPolicy.ts';

const encoder = new TextEncoder();
const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const keyFor = (secret: string) => crypto.subtle.importKey('raw', encoder.encode(`editorial-read-only-preview:v1:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
/** Purpose-bound read-only capability. Never accepted by approval or publishing actions. */
export async function createPreviewToken(id: string, secret: string, now = Date.now()): Promise<string> {
  const payload = `${id}.${Math.floor((now + 14 * 864e5) / 1000)}`;
  const signature = await crypto.subtle.sign('HMAC', await keyFor(secret), encoder.encode(payload));
  return `${payload}.${hex(new Uint8Array(signature))}`;
}
export async function verifyPreviewToken(token: string, secret: string, now = Date.now()): Promise<string | null> {
  const match = /^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.(\d{10})\.([a-f0-9]{64})$/.exec(token);
  if (!match || Number(match[2]) * 1000 <= now) return null;
  const signature = Uint8Array.from(match[3].match(/../g)!, b => parseInt(b, 16));
  const valid = await crypto.subtle.verify('HMAC', await keyFor(secret), signature, encoder.encode(`${match[1]}.${match[2]}`));
  return valid ? match[1] : null;
}

/** Embed the saved newsletter, not a second independently composed version. */
export function reviewEmailContent(ed: { draft: EditorialDraft; newsletterHtml: string }, articlePreviewUrl: string, internal = true): string {
  const newsletter = ed.newsletterHtml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? ed.newsletterHtml;
  const previewBody = newsletter.replace(/href="https:\/\/www\.drake\.fitness\/insights\/[^" ]*"/g, `href="${htmlEscape(articlePreviewUrl)}"`);
  return `<p style="margin:0 0 16px">${internal ? 'Internal preview — nothing published yet. Opening the preview does not approve or send anything.' : 'Preview the website article and the complete newsletter below.'}</p>
${emailButton('Preview website article', articlePreviewUrl, 'system')}
<p style="margin:0 0 8px;font-size:12px;color:#5f6b6d">Newsletter subject</p><p style="margin:0 0 8px;font-weight:700">${htmlEscape(ed.draft.newsletter.subject)}</p>
<p style="margin:0 0 24px;font-size:13px;color:#5f6b6d">Preview text: ${htmlEscape(ed.draft.newsletter.preheader)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:1px solid #e3e8e8;padding-top:16px">${previewBody}</td></tr></table>
${internal ? emailButton('Manage in the editorial queue', 'https://www.drake.fitness/admin/blog', 'system') : ''}`;
}
