/** Audience routing is planning only: attendance never establishes marketing consent. */
export function returnSegment(lastAttended: string | null, active: boolean, today: string): 'warm' | 'recent' | 'archive' | 'legacy' | 'active' {
  if (active) return 'active';
  if (!lastAttended) return 'legacy';
  const year = Number(today.slice(0, 4));
  const lastYear = Number(lastAttended.slice(0, 4));
  return lastYear === year ? 'warm' : lastYear === year - 1 ? 'recent' : 'archive';
}
export function combineTransferPacks<T extends {email: string; plan_key: string | null; credits: number; credits_expire_on: string | null; problem: string | null}>(rows: T[]): T[] {
  const combined: T[] = [];
  for (const row of rows) {
    const prior = combined.find(item => item.email === row.email && !item.problem);
    if (prior && !prior.plan_key && !row.plan_key && row.problem === 'Listed more than once in this file' && prior.credits_expire_on === row.credits_expire_on && row.credits > 0 && prior.credits + row.credits <= 200) {
      prior.credits += row.credits;
    } else combined.push({...row});
  }
  return combined;
}
