import { test, expect } from 'bun:test';
import { currentClientDirectory, type ClientSnapshot, type ClientTransfer } from '../src/lib/currentClients';
const snapshot: ClientSnapshot = { email: 'person@example.com', full_name: 'Current Client', phone: null, classes: 25, last_attended: '2026-12-09' };
const transfer: ClientTransfer = { email: 'PERSON@example.com', first_name: 'Current', last_name: 'Client', plan_key: null, credits: 7, source_pass: '10-pack', next_billing_date: null, credits_expire_on: '2027-01-01', status: 'pending' };
test('current pass holders remain visible without an app account or eligible transfer', () => {
  const rows = currentClientDirectory([snapshot], []);
  expect(rows).toHaveLength(1);
  expect(rows[0].email).toBe('person@example.com');
  expect(rows[0].transfer).toBeNull();
});
test('a transferred client appears once and retains exact punches without activation', () => {
  const rows = currentClientDirectory([snapshot], [transfer]);
  expect(rows).toHaveLength(1);
  expect(rows[0].transfer?.credits).toBe(7);
  expect(rows[0].transfer?.status).toBe('pending');
  expect(transfer.status).toBe('pending');
});
test('staged transfers missing from the current-pass snapshot are still visible', () => {
  expect(currentClientDirectory([], [transfer])[0].email).toBe('PERSON@example.com');
});