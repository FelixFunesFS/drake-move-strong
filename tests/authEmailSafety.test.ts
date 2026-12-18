import { expect, test } from 'bun:test';
import { authenticationEmailContent } from '../supabase/functions/_shared/emailDesign';

test('authentication mail escapes account fields and verification codes', () => {
  const html = authenticationEmailContent({ eyebrow: 'Security', heading: 'Verify', message: 'Secure', note: 'Private', token: '<script>bad()</script>', detail: {label: 'Email', value: '<img src=x onerror=bad()>'} });
  expect(html).not.toContain('<script>bad()');
  expect(html).not.toContain('<img src=x');
  expect(html).toContain('&lt;script&gt;bad()&lt;/script&gt;');
});
test('authentication action preserves signed query parameters without markup injection', () => {
  const html = authenticationEmailContent({ eyebrow: 'Security', heading: 'Verify', message: 'Secure', note: 'Private', action: { label: 'Confirm', url: 'https://www.drake.fitness/auth?token=abc&next="member"' } });
  expect(html).toContain('href="https://www.drake.fitness/auth?token=abc&amp;next=&quot;member&quot;"');
});
