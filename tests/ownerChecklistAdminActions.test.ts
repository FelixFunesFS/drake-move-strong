import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../supabase/functions/owner-checklist/index.ts', import.meta.url), 'utf8');

// Every owner-team action has to be listed in the sign-in gate, or it falls through to the
// private-link path and comes back as "This link has expired or was replaced."
const adminActions = [...source.matchAll(/z\.literal\('(admin_[a-z_]+)'\)/g)].map(m => m[1]);
const gate = source.split('\n').find(line => line.includes("input.action === 'admin_view'")) ?? '';

test('the checklist defines owner-team actions', () => {
  expect(adminActions.length).toBeGreaterThan(0);
});

test('every owner-team action is accepted by the sign-in gate', () => {
  for (const action of adminActions) {
    expect(gate).toContain(`'${action}'`);
  }
});

test('the short link action is one of them', () => {
  expect(adminActions).toContain('admin_short_link');
  expect(gate).toContain("'admin_short_link'");
});
