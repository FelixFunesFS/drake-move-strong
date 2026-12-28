import { expect, test } from 'bun:test';
import { CHECKLIST_ITEMS, CHECKLIST_SECTIONS, checklistGroups, nextChecklistGroup, DAVID_ITEMS, OTHER, answerSummary, canAnswer, checklistItem, checklistProgress, currentPhase, finishedThrough, itemPhase, phaseStates, resolveAnswer, studioFacts } from '../supabase/functions/_shared/ownerChecklist';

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
test('the checklist is complete when David finishes his items; the owner team\'s follow-through never holds him up', () => {
  const all = DAVID_ITEMS.map(item => ({ item_key: item.key, done: true }));
  expect(checklistProgress(all)).toEqual({ done: DAVID_ITEMS.length, total: DAVID_ITEMS.length, complete: true });
  expect(checklistProgress(all.slice(1)).complete).toBe(false);
  expect(checklistProgress([...all.slice(1), { item_key: 'made_up', done: true }, { item_key: 'listing_facebook', done: true }]).complete).toBe(false);
  expect(CHECKLIST_ITEMS.length).toBeGreaterThan(DAVID_ITEMS.length);
});
test('a step opens only when the one before it is finished', () => {
  const done = (phase: number) => DAVID_ITEMS.filter(i => itemPhase(i) <= phase).map(i => ({ item_key: i.key, done: true }));
  const message = checklistItem('msg_checkin')!, screen = checklistItem('studio_screen')!, google = checklistItem('listing_facebook')!;
  const start = phaseStates([]);
  expect(start.map(p => p.unlocked)).toEqual([true, false, false]);
  expect(currentPhase(start).id).toBe(1);
  expect(canAnswer(message, start, 'david')).toBe(false);
  expect(canAnswer(message, phaseStates(done(1).slice(1)), 'david')).toBe(false);
  const two = phaseStates(done(1));
  expect(finishedThrough(two)).toBe(1);
  expect(currentPhase(two).id).toBe(2);
  expect(canAnswer(message, two, 'david')).toBe(true);
  expect(canAnswer(screen, two, 'david')).toBe(false);
  expect(finishedThrough(phaseStates(done(3)))).toBe(3);
  // The owner team's items are theirs alone, and David can never tick them.
  expect(canAnswer(google, phaseStates(done(3)), 'david')).toBe(false);
  expect(canAnswer(google, [], 'team')).toBe(true);
  expect(canAnswer(message, [], 'team')).toBe(false);
});
test('a step that has opened stays open if an earlier answer is changed', () => {
  expect(phaseStates([], 1).map(p => p.unlocked)).toEqual([true, true, false]);
  expect(finishedThrough(phaseStates([], 1))).toBe(0);
});
test('listings copy the hours David confirmed, and stay blank until he answers', () => {
  const hours = (answers: Parameters<typeof studioFacts>[0]) => studioFacts(answers).find(f => f.label === 'Weekday hours')!.value;
  expect(hours([])).toBe('');
  expect(hours([{ item_key: 'hours_weekday', done: false, choice: OTHER, note: null }])).toBe('');
  expect(hours([{ item_key: 'hours_weekday', done: true, choice: '6:00 AM – 7:00 PM', note: null }])).toBe('6:00 AM – 7:00 PM');
  expect(hours([{ item_key: 'hours_weekday', done: true, choice: OTHER, note: 'Mon–Thu 6–7, Fri 6–12' }])).toBe('Mon–Thu 6–7, Fri 6–12');
  expect(studioFacts([]).find(f => f.label === 'Address')!.value).toContain('Suite 102');
});
test('answers read plainly in the completion email', () => {
  expect(answerSummary(checklistItem('hours_sunday')!, { done: true, choice: 'Closed', note: null })).toBe('Closed');
  expect(answerSummary(checklistItem('hours_sunday')!, { done: true, choice: OTHER, note: 'Open 9–11' })).toBe('Other: Open 9–11');
  expect(answerSummary(checklistItem('listing_bing')!, null)).toBe('Not started');
});
test('clearing or undoing an answer never closes a step that already opened', () => {
  const cleared = resolveAnswer(checklistItem('hours_sunday')!, { choice: null, note: null });
  expect(cleared).toEqual({ ok: true, value: { done: false, choice: null, note: null } });
  const stepOne = DAVID_ITEMS.filter(i => itemPhase(i) === 1).map(i => ({ item_key: i.key, done: i.key !== 'hours_sunday' }));
  // Step 2 was announced (reached = 1) before he cleared a step 1 answer: it stays open, step 3 stays shut.
  const phases = phaseStates(stepOne, 1);
  expect(phases.map(p => p.unlocked)).toEqual([true, true, false]);
  expect(canAnswer(checklistItem('msg_checkin')!, phases, 'david')).toBe(true);
  expect(finishedThrough(phases)).toBe(0);
});

test('one unfinished group opens next and completed groups remain reviewable', () => {
  const groups = checklistGroups(DAVID_ITEMS, CHECKLIST_SECTIONS, 1);
  expect(nextChecklistGroup(groups, [])).toBe('Payments');
  expect(groups[0].items.map(i => i.key)).toEqual(['stripe_invite']);
  const stripe = [{ item_key: 'stripe_invite', done: true }];
  expect(nextChecklistGroup(groups, stripe)).toBe('Hours and policies');
  const basics = groups[1].items.map(i => ({ item_key: i.key, done: true }));
  expect(nextChecklistGroup(groups, [...stripe, ...basics])).toBe('listing_yelp');
  expect(groups.filter(g => g.items[0].section === 'Listings').every(g => g.items.length === 1)).toBe(true);
  expect(nextChecklistGroup(groups, DAVID_ITEMS.map(i => ({ item_key: i.key, done: true })))).toBeNull();
  expect(groups[1].items).toHaveLength(5);
  expect(phaseStates([])[0].total).toBe(10);
});
test('message previews are reviewed one at a time without changing saved approvals', () => {
  const groups = checklistGroups(DAVID_ITEMS, CHECKLIST_SECTIONS, 2);
  expect(groups.map(g => g.key)).toEqual(['msg_checkin', 'msg_recovery', 'msg_rebook']);
  expect(nextChecklistGroup(groups, [{ item_key: 'msg_checkin', done: true }])).toBe('msg_recovery');
  expect(nextChecklistGroup(groups, [{ item_key: 'msg_checkin', done: false }])).toBe('msg_checkin');
});
test('Facebook belongs to Margery; MapQuest, Waze, Nextdoor and Google are paused for end of launch', () => {
  expect(canAnswer(checklistItem('listing_facebook')!, [], 'team')).toBe(true);
  const start = phaseStates([]);
  for (const key of ['listing_google', 'listing_mapquest', 'listing_waze', 'listing_nextdoor']) {
    const item = checklistItem(key)!;
    expect(item.paused).toBe(true);
    expect(itemPhase(item)).toBe(1);
    expect(item.facts).toBe(true);
    expect(DAVID_ITEMS.some(i => i.key === key)).toBe(false);
    expect(canAnswer(item, start, 'david')).toBe(false);
    expect(canAnswer(item, [], 'team')).toBe(false);
  }
  const stepOneDone = DAVID_ITEMS.filter(i => itemPhase(i) === 1).map(i => ({ item_key: i.key, done: true }));
  expect(stepOneDone).toHaveLength(10);
  expect(phaseStates(stepOneDone)[0].complete).toBe(true);
  expect(phaseStates(stepOneDone)[1].unlocked).toBe(true);
});

test('Instagram is not part of David’s checklist or required for phase completion', () => {
  expect(checklistItem('listing_instagram')).toBeUndefined();
  const complete = DAVID_ITEMS.map(i => ({ item_key: i.key, done: true }));
  expect(checklistProgress(complete).complete).toBe(true);
  expect(phaseStates(complete).every(p => p.complete)).toBe(true);
});
