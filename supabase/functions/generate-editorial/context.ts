import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

const SEASONS = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer, hot and humid', 'summer, hot and humid', 'summer, hot and humid', 'early fall, still warm', 'fall', 'fall', 'winter holidays'];
type Row = { title: string; topic: string; owner_note: string | null; revisions: { note?: string }[] | null };

/** Real, non-personal studio context so editions feel current, avoid repeats and learn from past review notes. Best effort. */
export async function studioContext(db: SupabaseClient, now = new Date(), currentTitle = '') {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);
  const soon = new Date(now.getTime() + 30 * 864e5).toISOString().slice(0, 10);
  const [classes, challenges, editions, posts] = await Promise.all([
    db.from('class_types').select('name,description').eq('is_active', true).order('sort_order').limit(10),
    db.from('challenges').select('title,description,starts_on,ends_on').eq('status', 'published').gte('ends_on', today).lte('starts_on', soon).limit(3),
    db.from('editorial_editions').select('title,topic,owner_note,revisions:edition->revisions').order('created_at', { ascending: false }).limit(12),
    db.from('blog_posts').select('title').order('published_at', { ascending: false }).limit(15),
  ]);
  for (const result of [classes, challenges, editions, posts]) if (result.error) console.warn('editorial context', result.error.message);
  const rows = (editions.data ?? []) as unknown as Row[];
  const feedback = rows.flatMap(row => [row.owner_note, ...(row.revisions ?? []).map(item => item.note)]).filter((note): note is string => Boolean(note?.trim())).slice(0, 8);
  return {
    season: SEASONS[Number(today.slice(5, 7)) - 1], place: 'Charleston, the Lowcountry',
    classes: (classes.data ?? []).map(item => ({ name: item.name, about: (item.description ?? '').slice(0, 160) })),
    memberChallenges: (challenges.data ?? []).map(item => ({ title: item.title, about: (item.description ?? '').slice(0, 300), starts: item.starts_on, ends: item.ends_on, cost: 'free for members' })),
    alreadyCovered: [...new Set([...rows.map(row => row.title), ...(posts.data ?? []).map(post => post.title)])].filter(title => title !== currentTitle),
    pastFeedback: [...new Set(feedback)],
  };
}
