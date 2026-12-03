import { addDaysToKey, studioDateKey, studioToUtc } from '@/lib/studioTime';

export type RangePreset = 'last7' | 'last28' | 'last84' | 'year' | 'custom';
export const RANGE_LABEL: Record<RangePreset, string> = { last7: 'Last 7 days', last28: 'Last 4 weeks', last84: 'Last 12 weeks', year: 'This year', custom: 'Custom dates' };

/** Report windows are whole studio days (Eastern): from midnight of the first day to midnight after the last. */
export function reportRange(preset: RangePreset, now: Date, custom?: { from: string; to: string }): { from: Date; to: Date } {
  const today = studioDateKey(now);
  if (preset === 'custom' && custom?.from && custom.to && custom.from <= custom.to) {
    return { from: studioToUtc(custom.from, '00:00'), to: studioToUtc(addDaysToKey(custom.to, 1), '00:00') };
  }
  const to = studioToUtc(addDaysToKey(today, 1), '00:00');
  if (preset === 'year') return { from: studioToUtc(`${today.slice(0, 4)}-01-01`, '00:00'), to };
  const days = preset === 'last7' ? 7 : preset === 'last84' ? 84 : 28;
  return { from: studioToUtc(addDaysToKey(today, -(days - 1)), '00:00'), to };
}

/** Whole-number percentage that never divides by zero or exceeds 100 for a part of a whole. */
export function pct(part: number, whole: number): number {
  if (!whole || whole <= 0) return 0;
  return Math.round((Math.min(Math.max(part, 0), whole) / whole) * 100);
}

/** Intro members who became paying members, compared with the studio's conversion target. */
export function introConversion(paidFromIntro: number, intro: number, targetPct: number) {
  const rate = pct(paidFromIntro, intro);
  return { rate, onTarget: intro > 0 && rate >= targetPct };
}

export const centsToUsd = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format((cents || 0) / 100);

export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const escape = (val: string | number | null | undefined) => {
    const str = String(val ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  return [headers.map(escape).join(','), ...rows.map(r => r.map(escape).join(','))].join('\n');
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const url = URL.createObjectURL(new Blob([toCsv(headers, rows)], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  URL.revokeObjectURL(url);
}
