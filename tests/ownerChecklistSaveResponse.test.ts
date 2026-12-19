import { expect, test } from 'bun:test';
import { saveResponse } from '../supabase/functions/owner-checklist/saveResponse';

test('published checklist saves still return the answer used by the original client', () => {
  const answer = { item_key: 'hours_sunday', done: true, choice: 'Closed', note: null, updated_at: '2026-12-19T02:30:00Z' };
  const previous = { answers: [{ ...answer, choice: 'Private sessions by appointment' }] };
  const result = saveResponse({ answers: [answer], progress: { done: 1, total: 10 } }, answer);
  // Exactly the published client's cache update which failed in the screenshot.
  const answers = [...previous.answers.filter(a => a.item_key !== result.answer.item_key), result.answer];
  expect(answers).toEqual([answer]);
  expect(result.progress.done).toBe(1);
});

test('phased checklist saves keep the full view alongside the legacy answer', () => {
  const answer = { item_key: 'hours_sunday', done: true, choice: 'Closed', note: null };
  const view = { answers: [answer], phases: [{ id: 2, unlocked: true }], items: [{ key: 'msg_checkin' }], questions: [] };
  const result = saveResponse(view, answer);
  expect(result.answers).toEqual([answer]);
  expect(result.phases).toEqual(view.phases);
  expect(result.items).toEqual(view.items);
  expect(result.questions).toEqual([]);
});