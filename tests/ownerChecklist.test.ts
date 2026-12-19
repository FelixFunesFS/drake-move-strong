import { expect, test } from 'bun:test';
import { CHECKLIST_ITEMS, OTHER, answerSummary, checklistItem, checklistProgress, resolveAnswer } from '../supabase/functions/_shared/ownerChecklist';

test('a task is done only when ticked', () => {
  const item = checklistItem('listing_yelp')!;
  expect(resolveAnswer(item, { done: true })).toEqual({ ok: true, value: { done: true, choice: null, note: null } });
  expect(resolveAnswer(item, { note: 'waiting on Yelp' })).toEqual({ ok: true, value: { done: false, choice: null, note: 'waiting on Yelp' } });
});
test('a decision needs a listed answer, and "something else" needs detail', () => {
  const item = checklistItem('cancel_window')!;
  expect(resolveAnswer(item, { choice: '2 hours before class', done: false }).ok && resolveAnswer(item, { choice: '2 hours before class' })).toMatchObject({ value: { done: true } });
  expect(resolveAnswer(item, { choice: '1 week' }).ok).toBe(false);
  expect(resolveAnswer(item, { choice: OTHER })).toMatchObject({ value: { done: false } });
  expect(resolveAnswer(item, { choice: OTHER, note: '4 hours' })).toMatchObject({ value: { done: true, note: '4 hours' } });
  expect(resolveAnswer(item, { done: true })).toMatchObject({ value: { done: false } });
});
test('a written answer cannot be marked done while empty', () => {
  const item = checklistItem('pilot_members')!;
  expect(resolveAnswer(item, { done: true, note: '  ' })).toMatchObject({ value: { done: false } });
  expect(resolveAnswer(item, { note: 'Alex, Sam' })).toMatchObject({ value: { done: true } });
});
test('the checklist is complete only when every item is done', () => {
  const all = CHECKLIST_ITEMS.map(item => ({ item_key: item.key, done: true }));
  expect(checklistProgress(all)).toEqual({ done: CHECKLIST_ITEMS.length, total: CHECKLIST_ITEMS.length, complete: true });
  expect(checklistProgress(all.slice(1)).complete).toBe(false);
  expect(checklistProgress([...all.slice(1), { item_key: 'made_up', done: true }]).complete).toBe(false);
});
test('answers read plainly in the completion email', () => {
  expect(answerSummary(checklistItem('hours_sunday')!, { done: true, choice: 'Closed', note: null })).toBe('Closed');
  expect(answerSummary(checklistItem('hours_sunday')!, { done: true, choice: OTHER, note: 'Open 9–11' })).toBe('Other: Open 9–11');
  expect(answerSummary(checklistItem('listing_bing')!, null)).toBe('Not started');
});
