import { describe, test, expect } from 'bun:test';
import { editorialHtml, type EditorialDraft } from '../supabase/functions/generate-editorial/policy';
describe('editorial draft safety', () => {
  test('model content is escaped rather than executable article HTML', () => {
    const draft = { sections: [{ heading: '<script>alert(1)</script>', paragraphs: ['<img src=x onerror=alert(1)>'] }] } as EditorialDraft;
    const html = editorialHtml(draft);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;');
  });
});
