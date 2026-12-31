import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

const SEASONS = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer, hot and humid', 'summer, hot and humid', 'summer, hot and humid', 'early fall, still warm', 'fall', 'fall', 'winter holidays'];
type Row = { title: string; topic: string; owner_note: string | null; revisions: { note?: string }[] | null };

type Round = { pitches: { title: string; hook: string }[]; picked_index: number | null; note: string | null };

/** Real, non-personal studio context so editions feel current, avoid repeats and learn from past review notes. Best effort. */
export async function studioContext(db: SupabaseClient, now = new Date(), currentTitle = '') {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);
  const soon = new Date(now.getTime() + 30 * 864e5).toISOString().slice(0, 10);
  const [classes, challenges, editions, posts, rounds] = await Promise.all([
    db.from('class_types').select('name,description').eq('is_active', true).order('sort_order').limit(10),
    db.from('challenges').select('title,description,starts_on,ends_on').eq('status', 'published').gte('ends_on', today).lte('starts_on', soon).limit(3),
    db.from('editorial_editions').select('title,topic,owner_note,revisions:edition->revisions').order('created_at', { ascending: false }).limit(12),
    db.from('blog_posts').select('title').order('published_at', { ascending: false }).limit(15),
    db.from('editorial_pitches').select('pitches,picked_index,note').in('status', ['picked', 'passed']).order('created_at', { ascending: false }).limit(10),
  ]);
  for (const result of [classes, challenges, editions, posts, rounds]) if (result.error) console.warn('editorial context', result.error.message);
  const rows = (editions.data ?? []) as unknown as Row[];
  const choices = (rounds.data ?? []) as unknown as Round[];
  const line = (pitch: Round['pitches'][number]) => `${pitch.title} | ${pitch.hook}`;
  const feedback = [...choices.map(round => round.note), ...rows.flatMap(row => [row.owner_note, ...(row.revisions ?? []).map(item => item.note)])].filter((note): note is string => Boolean(note?.trim())).slice(0, 8);
  return {
    season: SEASONS[Number(today.slice(5, 7)) - 1], place: 'Charleston, the Lowcountry',
    classes: (classes.data ?? []).map(item => ({ name: item.name, about: (item.description ?? '').slice(0, 160) })),
    memberChallenges: (challenges.data ?? []).map(item => ({ title: item.title, about: (item.description ?? '').slice(0, 300), starts: item.starts_on, ends: item.ends_on, cost: 'free for members' })),
    alreadyCovered: [...new Set([...rows.map(row => row.title), ...(posts.data ?? []).map(post => post.title)])].filter(title => title !== currentTitle),
    pastFeedback: [...new Set(feedback)],
    taste: {
      rounds: choices.length,
      chose: choices.flatMap(round => round.picked_index === null ? [] : round.pitches.slice(round.picked_index, round.picked_index + 1).map(line)),
      passedOver: choices.flatMap(round => round.pitches.filter((_, index) => index !== round.picked_index).map(line)).slice(0, 16),
    },
  };
}
