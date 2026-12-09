import { useSearchParams } from 'react-router-dom';

/** Search text kept in the address (`?q=`), so a filtered list survives a reload or a shared link. */
export function useSearchQuery(param = 'q') {
  const [params, setParams] = useSearchParams();
  const setQuery = (value: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (value) next.set(param, value); else next.delete(param);
    return next;
  }, { replace: true });
  return [params.get(param) ?? '', setQuery] as const;
}
