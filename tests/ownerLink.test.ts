import { expect, test } from 'bun:test';
import { keyFromLocation } from '../src/lib/ownerLink';
import { SHORT_CODE_ALPHABET, SHORT_CODE_LENGTH, shortCode } from '../supabase/functions/owner-checklist/shortCode';

test('short codes are ten unambiguous characters and differ every time', () => {
  const codes = Array.from({ length: 200 }, () => shortCode());
  for (const code of codes) {
    expect(code).toHaveLength(SHORT_CODE_LENGTH);
    expect([...code].every(c => SHORT_CODE_ALPHABET.includes(c))).toBe(true);
    expect(code).not.toMatch(/[0O1lI]/);
  }
  expect(new Set(codes).size).toBe(200);
});

test('the key is read from a short link and from the original long link', () => {
  const code = shortCode();
  expect(keyFromLocation(`/c/${code}`, '')).toBe(code);
  expect(keyFromLocation(`/c/${code}/`, '')).toBe(code);
  expect(keyFromLocation('/owner-checklist', `?token=${'a'.repeat(64)}`)).toBe('a'.repeat(64));
});

test('no other page gives up a key, and a guessable name is not a link', () => {
  expect(keyFromLocation('/pricing', `?token=${'a'.repeat(64)}`)).toBe('');
  expect(keyFromLocation('/c/david', '')).toBe('');
  expect(keyFromLocation('/owner-checklist', '')).toBe('');
});
