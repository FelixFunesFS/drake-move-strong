import { useSearchParams } from 'react-router-dom';
import { addDaysToKey, studioDateKey } from '@/lib/studioTime';

const validKey = (key: string | null): key is string => Boolean(key && /^\d{4}-\d{2}-\d{2}$/.test(key) && Number.isFinite(Date.parse(key)) && new Date(key).toISOString().slice(0, 10) === key);
export function useClassDate(minDate?: string, maxDate?: string) {
  const [params, setParams] = useSearchParams();
  const today = studioDateKey(new Date());
  const clamp = (key: string) => key < (minDate ?? key) ? minDate ?? key : key > (maxDate ?? key) ? maxDate ?? key : key;
  const rawDate = params.get('date');
  const date = clamp(validKey(rawDate) ? rawDate : today);
  const rawWeek = params.get('week');
  const anchor = validKey(rawWeek) ? rawWeek : today;
  const weekStart = date < anchor || date > addDaysToKey(anchor, 6) ? date : anchor;
  const choose = (nextDate: string, nextWeek = weekStart) => setParams(previous => {
    const next = new URLSearchParams(previous);
    next.set('date', clamp(nextDate)); next.set('week', nextWeek); next.delete('view');
    return next;
  }, { replace: true });
  return { date, weekStart, today, selectDate: (key: string) => choose(key), goToday: () => choose(today, today), shiftWeek: (direction: number) => {
    const nextWeek = addDaysToKey(weekStart, direction * 7);
    choose(addDaysToKey(date, direction * 7), nextWeek);
  } };
}

