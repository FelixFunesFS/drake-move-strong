/** Counts are resolved by the database; never combine imported and native members. */
export interface StudioBaseline {
  source: 'punchpass' | 'app';
  available?: boolean;
  as_of?: string;
  current?: { memberships: number; packs: number; intros: number; unpaid: number; prepaid: number; specials: number };
  week?: { visits: number; people: number };
  month?: { visits: number; people: number };
}

export function studioOverviewMode(baseline?: StudioBaseline): 'snapshot' | 'unavailable' | 'app' {
  // Older cached reports must not silently display native zeros as the studio baseline.
  if (!baseline) return 'unavailable';
  if (baseline.source === 'app') return 'app';
  return baseline.available && baseline.current && baseline.as_of ? 'snapshot' : 'unavailable';
}