import { describe, it, expect } from 'vitest';
import { createPreviewToken, verifyPreviewToken, reviewEmailContent } from '../supabase/functions/editorial-approval/preview';
import type { EditorialDraft } from '../supabase/functions/_shared/editorialPolicy';

const id = '543f9e8c-96b1-43a9-9192-f52fe7129742';
const now = Date.parse('2026-12-30T00:00:00Z');
const secret = 'unit-test-only-secret';
describe('private read-only editorial preview', () => {
  it('opens only the signed edition and expires after fourteen days', async () => {
    const token = await createPreviewToken(id, secret, now);
    expect(await verifyPreviewToken(token, secret, now)).toBe(id);
    expect(await verifyPreviewToken(token, secret, now + 14 * 864e5)).toBeNull();
  });
  it('rejects tampering, another signing key, and an owner approval token', async () => {
    const token = await createPreviewToken(id, secret, now);
    expect(await verifyPreviewToken(token.replace(id, '123188eb-2560-48b7-adf9-fb081730edbd'), secret, now)).toBeNull();
    expect(await verifyPreviewToken(token, 'wrong-key', now)).toBeNull();
    expect(await verifyPreviewToken('a'.repeat(64), secret, now)).toBeNull();
  });
  it('keeps pick links and preview links from standing in for each other', async () => {
    const pick = await createPreviewToken(id, secret, now, 'editorial-pick');
    expect(await verifyPreviewToken(pick, secret, now, 'editorial-pick')).toBe(id);
    expect(await verifyPreviewToken(pick, secret, now)).toBeNull();
    expect(await verifyPreviewToken(await createPreviewToken(id, secret, now), secret, now, 'editorial-pick')).toBeNull();
  });
  it('embeds the saved newsletter with a working private article link, not a rewritten newsletter', () => {
    const draft = { newsletter: { subject: 'Strength & recovery', preheader: 'Your <weekly> read' } } as EditorialDraft;
    const html = reviewEmailContent({ draft, newsletterHtml: '<html><body><img src="https://example.com/photo.jpg"><p>Actual saved newsletter copy</p><a href="https://www.drake.fitness/insights/draft">Read the full article</a></body></html>' }, 'https://www.drake.fitness/editorial-approval?preview=signed&content=article');
    expect(html).toContain('Actual saved newsletter copy');
    expect(html).toContain('https://example.com/photo.jpg');
    expect(html).toContain('preview=signed&amp;content=article');
    expect(html).not.toContain('/insights/draft');
    expect(html).toContain('Strength &amp; recovery');
    expect(html).toContain('Your &lt;weekly&gt; read');
    expect(html).toContain('Opening the preview does not approve');
  });
});
