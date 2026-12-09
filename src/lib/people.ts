/** Names and search for member lists, so every screen shows and matches people the same way. */
export interface Named { first_name: string | null; last_name: string | null; email?: string | null }

export const personName = (person: Named | null | undefined, fallback = 'Member') =>
  `${person?.first_name ?? ''} ${person?.last_name ?? ''}`.trim() || person?.email || fallback;

/** True when the search text appears in the person's name or email; an empty search matches everyone. */
export function matchesPerson(person: Named, query: string) {
  const text = query.trim().toLowerCase();
  return !text || `${person.first_name ?? ''} ${person.last_name ?? ''} ${person.email ?? ''}`.toLowerCase().includes(text);
}
