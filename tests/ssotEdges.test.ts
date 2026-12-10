import { expect, test } from 'bun:test';
import { inquiryReplyTo } from '../supabase/functions/_shared/ownerInquiry';
import { buildImportRows, guessPlan, normalizeImportEmail } from '../src/lib/memberImport';
import { rosterOccupancy } from '../src/lib/rosterOccupancy';

test('individual inquiry replies use the visitor address', () => {
  expect(inquiryReplyTo(' visitor@example.com ')).toBe('visitor@example.com');
  expect(inquiryReplyTo(null)).toBeUndefined();
});
test('reply headers reject injected or multiple addresses', () => {
  for (const value of ['a@example.com\r\nBcc: b@example.com', 'a@example.com,b@example.com', 'Name <a@example.com>', 'invalid']) expect(inquiryReplyTo(value)).toBeUndefined();
});
test('legacy email normalization never guesses a replacement identity', () => {
  expect(normalizeImportEmail(' Veteran@Gmail.con ')).toBe('veteran@gmail.con');
  const [row] = buildImportRows([[' Veteran@Gmail.con ', '10 Class Pass', '7', '2027-01-10']], { email: 0, pass: 1, credits: 2, credits_expire_on: 3 }, guessPlan, '2026-12-10');
  expect(row.email).toBe('veteran@gmail.con');
  expect(row.problem).toBe('Email domain may contain a typo; confirm the address before importing');
});
test('normal email casing and whitespace do not block a valid transfer', () => {
  const [row] = buildImportRows([[' Veteran@Example.com ', '10 Class Pass', '7', '2027-01-10']], { email: 0, pass: 1, credits: 2, credits_expire_on: 3 }, guessPlan, '2026-12-10');
  expect(row.email).toBe('veteran@example.com');
  expect(row.problem).toBeNull();
});
test('10 occupied spots with 2 app names leaves an 8-spot gap, not 10 extra bookings', () => {
  expect(rosterOccupancy(10, [{ status: 'confirmed' }, { status: 'completed' }])).toEqual({ appBookings: 2, effective: 10, additionalHeld: 8 });
});
test('app-only and unknown occupancy never invent external bookings', () => {
  expect(rosterOccupancy(2, [{ status: 'confirmed' }, { status: 'no_show' }, { status: 'cancelled' }]).additionalHeld).toBe(0);
  expect(rosterOccupancy(undefined, []).effective).toBeNull();
  expect(rosterOccupancy(1, [{ status: 'confirmed' }, { status: 'completed' }]).additionalHeld).toBe(0);
});