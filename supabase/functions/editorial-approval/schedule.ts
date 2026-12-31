// Pure scheduling helpers shared by the function and its tests.
export interface EditorialTopic { angle: 'educational' | 'longevity' | 'nutrition' | 'community' | 'seasonal' | 'mailbag'; topic: string; months?: number[] }
/** Evergreen ideas built around everyday moments. `months` limits a topic to its season. */
export const TOPICS: EditorialTopic[] = [
  { angle: 'educational', topic: 'The hinge you already do: closing the car door with your hips, and how it becomes a deadlift' },
  { angle: 'longevity', topic: 'Grip strength: the everyday test hiding in jars, luggage and grocery bags' },
  { angle: 'mailbag', topic: 'Am I supposed to be sore? What soreness does and does not tell you about a workout' },
  { angle: 'community', topic: 'The class you almost skipped: small ways to make showing up the easy choice' },
  { angle: 'educational', topic: 'The second before the lift: how to set up so the kettlebell feels lighter' },
  { angle: 'nutrition', topic: 'What to eat before an early class when you are not a breakfast person' },
  { angle: 'longevity', topic: 'Getting up off the floor: why the Turkish get-up is worth practicing slowly' },
  { angle: 'mailbag', topic: 'Do I need to get in shape before I start? What the first few classes are really for' },
  { angle: 'educational', topic: 'Loaded carries: the simplest exercise in the room and what it teaches your whole body' },
  { angle: 'community', topic: 'How to make the new person’s first class easier, from the regulars’ side of the room' },
  { angle: 'longevity', topic: 'How to train on a low-energy day without skipping it or paying for it tomorrow' },
  { angle: 'educational', topic: 'Breathing with a kettlebell in your hands: the exhale most people forget' },
  { angle: 'nutrition', topic: 'The after-class dinner for nights when nobody wants to cook' },
  { angle: 'mailbag', topic: 'How many days a week is enough? Finding a rhythm you can keep for years' },
  { angle: 'educational', topic: 'The goblet squat and the low couch: strength for sitting down and standing up' },
  { angle: 'longevity', topic: 'Balance practice for people who are sure they do not need balance practice' },
  { angle: 'community', topic: 'Your first class back after time away: what to do, what to leave at the door' },
  { angle: 'educational', topic: 'What your feet are doing while your arms press: building an overhead press from the ground' },
  { angle: 'longevity', topic: 'Five minutes of mobility for bodies that sit in traffic and at desks' },
  { angle: 'mailbag', topic: 'When should I pick up a heavier bell, and when should I stay put?' },
  { angle: 'seasonal', topic: 'A January plan you will still like in March', months: [1] },
  { angle: 'seasonal', topic: 'Bridge season legs: strength work that helps walkers and runners', months: [2, 3] },
  { angle: 'seasonal', topic: 'Training through Lowcountry heat: pacing, water and an honest effort', months: [6, 7, 8] },
  { angle: 'seasonal', topic: 'Holiday weeks: keeping the thread when the routine falls apart', months: [11, 12] },
];
const PHOTOS = { educational: 'david-coaching-form.jpg', mailbag: 'david-coaching-form.jpg', longevity: 'studio-full-view.jpg', seasonal: 'studio-full-view.jpg', nutrition: 'group-overhead-press-class.jpg', community: 'group-overhead-press-class.jpg' } as const;
/** Two or three modules per edition: enough variety without crowding a one-minute read. */
const FEATURES: Record<EditorialTopic['angle'], string[]> = {
  educational: ['infographic', 'mailbag'], longevity: ['research', 'checklist', 'mailbag'], nutrition: ['checklist', 'fact', 'mailbag'],
  community: ['checklist', 'mailbag'], seasonal: ['checklist', 'mailbag'], mailbag: ['infographic', 'research', 'mailbag'],
};

/** Studio (Eastern) calendar date as YYYY-MM-DD. */
export function studioDate(now: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
const CADENCE_DAYS = 14;
const dayNumber = (date: string) => Math.round(Date.parse(`${date}T12:00:00Z`) / 864e5);
/** Ideas go out every other Tuesday, counted from the edition week of Dec 29, 2026. */
export function isEditionWeek(now: Date) {
  const days = dayNumber(studioDate(now)) - dayNumber('2026-12-29');
  return ((days % CADENCE_DAYS) + CADENCE_DAYS) % CADENCE_DAYS < 7;
}
/** The next Thursday strictly after today's studio date, at least two weeks from every date already `taken`. */
export function nextPublishDate(now: Date, taken: string[] = []) {
  const d = new Date(`${studioDate(now)}T12:00:00Z`);
  const add = ((4 - d.getUTCDay() + 7) % 7) || 7;
  d.setUTCDate(d.getUTCDate() + add);
  const busy = taken.map(dayNumber);
  while (busy.some(day => Math.abs(day - dayNumber(d.toISOString().slice(0, 10))) < CADENCE_DAYS)) d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString().slice(0, 10);
}
/** Topics for the date: unwritten first, then longest-unseen, preferring a change of angle and anything in season. `used` and `seen` are newest first. */
function rank(date: Date, used: string[], seen: string[], exclude: string[], lastAngle?: string) {
  const month = Number(studioDate(date).slice(5, 7));
  const age = (list: string[], topic: string) => { const index = list.indexOf(topic); return index < 0 ? Number.MAX_SAFE_INTEGER : index; };
  return TOPICS.filter(item => !exclude.includes(item.topic) && (!item.months || item.months.includes(month)))
    .sort((a, b) => age(used, b.topic) - age(used, a.topic) || age(seen, b.topic) - age(seen, a.topic) || Number(a.angle === lastAngle) - Number(b.angle === lastAngle) || Number(Boolean(b.months)) - Number(Boolean(a.months)));
}
const angleOf = (topic?: string) => TOPICS.find(item => item.topic === topic)?.angle;
export interface PitchIdea { topic: string; angle: EditorialTopic['angle']; promised: boolean }
/**
 * Three ideas with three different angles. One slot keeps the last edition's "Next up" promise.
 * `used` are topics already written and `seen` adds ideas already offered, so passed-over ideas rest and return later.
 */
export function planPitches(now: Date, used: string[], seen: string[], promised?: string): PitchIdea[] {
  const kept = TOPICS.find(item => item.topic === promised && !used.includes(item.topic));
  const ideas: PitchIdea[] = kept ? [{ topic: kept.topic, angle: kept.angle, promised: true }] : [];
  while (ideas.length < 3) {
    const ranked = rank(now, used, seen, ideas.map(item => item.topic), angleOf(used[0]));
    const next = ranked.find(item => !ideas.some(idea => idea.angle === item.angle)) ?? ranked[0];
    ideas.push({ topic: next.topic, angle: next.angle, promised: false });
  }
  return ideas;
}
/** The topic an edition may announce as "Next up"; the following round always offers it. */
export function planNext(now: Date, used: string[], seen: string[], topic: string) {
  return rank(new Date(now.getTime() + CADENCE_DAYS * 864e5), used, seen, [topic], angleOf(topic))[0].topic;
}
export const editionSetup = (angle: EditorialTopic['angle']) => ({ angle, photo: PHOTOS[angle], features: FEATURES[angle] });
