// Pure scheduling helpers shared by the function and its tests.
const ANGLES = [
  { angle: 'educational', topic: 'One coaching cue that makes your kettlebell swing safer and stronger', photo: 'david-coaching-form.jpg' },
  { angle: 'longevity', topic: 'Why recovery days matter as much as training days after 40', photo: 'studio-full-view.jpg' },
  { angle: 'nutrition', topic: 'Simple protein habits that support strength training', photo: 'group-overhead-press-class.jpg' },
  { angle: 'community', topic: 'How small classes and showing up together build consistency', photo: 'group-overhead-press-class.jpg' },
  { angle: 'educational', topic: 'Hip hinge basics: protecting your back while you lift', photo: 'david-coaching-form.jpg' },
  { angle: 'longevity', topic: 'Grip strength and why it predicts healthy aging', photo: 'studio-full-view.jpg' },
] as const;

/** Studio (Eastern) calendar date as YYYY-MM-DD. */
export function studioDate(now: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
/** The next Thursday strictly after today's studio date (Thursday 9 AM is the send/publish slot). */
export function nextPublishDate(now: Date) {
  const d = new Date(`${studioDate(now)}T12:00:00Z`);
  const add = ((4 - d.getUTCDay() + 7) % 7) || 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}
/** Rotates through evergreen angles by ISO-ish week number so consecutive weeks differ. */
export function weeklyTopic(now: Date) {
  const week = Math.floor(now.getTime() / (7 * 864e5));
  return ANGLES[week % ANGLES.length];
}
