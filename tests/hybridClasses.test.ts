import { expect, test } from 'bun:test';
import { groupHybridClasses, slotWorkoutSession, type HybridSession } from '../src/lib/hybridClasses';
const studio: HybridSession = { id: 'studio', start_time: '2026-12-10T11:00:00Z', end_time: '2026-12-10T12:00:00Z', capacity: 12, booked_count: 9, coach_id: 'coach', status: 'scheduled', classes: { coach_id: 'coach', is_online: false, class_types: { name: 'KB Strong Group Fitness' } } };
const zoom: HybridSession = { ...studio, id: 'zoom', capacity: 10, booked_count: 5, classes: { ...studio.classes, is_online: true, class_types: { name: 'ZOOM KB STrong' } } };
test('matching Studio and Zoom share a slot with isolated 12 and 10 capacities', () => {
  const [slot] = groupHybridClasses([zoom, studio]);
  expect(slot.sessions.map(s => s.id)).toEqual(['studio', 'zoom']);
  expect(slot.sessions.map(s => s.capacity)).toEqual([12, 10]);
  expect(slot.sessions.map(s => s.booked_count)).toEqual([9, 5]);
});
test('different class, coach, start or end never pairs', () => {
  for (const changed of [{ ...zoom, coach_id: 'other' }, { ...zoom, start_time: '2026-12-10T11:15:00Z' }, { ...zoom, end_time: '2026-12-10T12:15:00Z' }, { ...zoom, classes: { ...zoom.classes, class_types: { name: 'Yoga' } } }]) expect(groupHybridClasses([studio, changed])).toHaveLength(2);
});
test('cancelled, unknown-mode and ambiguous duplicate sessions remain separate', () => {
  expect(groupHybridClasses([studio, { ...zoom, status: 'cancelled' }])).toHaveLength(2);
  expect(groupHybridClasses([studio, { ...zoom, classes: { ...zoom.classes, is_online: null } }])).toHaveLength(2);
  expect(groupHybridClasses([studio, zoom, { ...studio, id: 'studio-2' }])).toHaveLength(3);
});
test('unassigned sessions cannot be inferred as one coach', () => {
  const unassigned = (s: HybridSession) => ({ ...s, coach_id: null, classes: { ...s.classes, coach_id: null } });
  expect(groupHybridClasses([unassigned(studio), unassigned(zoom)])).toHaveLength(2);
});
test('same instant in different timezone notation pairs', () => {
  expect(groupHybridClasses([studio, { ...zoom, start_time: '2026-12-10T06:00:00-05:00', end_time: '2026-12-10T07:00:00-05:00' }])).toHaveLength(1);
});
test('single launcher resumes live Zoom before Studio plan without mutating history', () => {
  const [slot] = groupHybridClasses([studio, zoom]);
  expect(slotWorkoutSession(slot, new Map([['zoom', {}]]), new Map([['studio', {}]])).id).toBe('zoom');
  expect(slotWorkoutSession(slot, undefined, new Map([['zoom', {}]])).id).toBe('zoom');
  expect(slotWorkoutSession(slot, undefined, undefined).id).toBe('studio');
  expect(studio.booked_count).toBe(9);
});
