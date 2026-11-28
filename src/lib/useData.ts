import { useEffect, useMemo, useState } from 'react';
import type { CalendarResult, ProviderStatus, SearchResult, Trip } from '../../shared/types';
import { isLocal } from '../../shared/matching';
import { api } from './api';

const memo = new Map<string, Promise<unknown>>();
function once<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!memo.has(key)) memo.set(key, fn().catch((e) => { memo.delete(key); throw e; }));
  return memo.get(key) as Promise<T>;
}

export function useProviders() {
  const [s, setS] = useState<ProviderStatus | null>(null);
  useEffect(() => { once('providers', api.providers).then(setS).catch(() => {}); }, []);
  return s;
}

export function useHolidays(start: string, end: string) {
  const [h, setH] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    const years = Array.from(new Set([+start.slice(0, 4), +end.slice(0, 4)]));
    once(`hol:${years}`, () => api.holidays(years)).then((list) => setH(new Map(list.map((x) => [x.date, x.name])))).catch(() => {});
  }, [start, end]);
  return h;
}

/** Calendarios de precios de todas las rutas del grupo (ida y vuelta de cada origen). */
export function useGroupCalendars(trip: Trip, deep: boolean) {
  const routes = useMemo(() => {
    const set = new Set<string>();
    for (const p of trip.participants) {
      if (isLocal(p, trip)) continue;
      for (const d of trip.destinations) {
        set.add(`${p.origin}-${d}`);
        set.add(`${d}-${p.origin}`);
      }
    }
    return [...set].sort();
  }, [trip]);

  const key = `${routes.join('|')}|${trip.windowStart}|${trip.windowEnd}|${deep}`;
  const [state, setState] = useState<{ key: string; cals: CalendarResult[]; loading: boolean; errors: string[] }>({ key: '', cals: [], loading: false, errors: [] });

  useEffect(() => {
    if (!routes.length) {
      setState({ key, cals: [], loading: false, errors: [] });
      return;
    }
    let alive = true;
    setState((s) => ({ ...s, key, loading: true }));
    const errors: string[] = [];
    Promise.all(
      routes.map((r) => {
        const [from, to] = r.split('-');
        return once(`cal:${r}:${trip.windowStart}:${trip.windowEnd}:${deep}`, () => api.calendar(from, to, trip.windowStart, trip.windowEnd, deep)).catch((e) => {
          errors.push(`${r}: ${e.message}`);
          return null;
        });
      }),
    ).then((res) => {
      if (alive) setState({ key, cals: res.filter((x): x is CalendarResult => !!x), loading: false, errors });
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { ...state, loading: state.loading || state.key !== key, routes };
}

export function useSearch(from: string | null, to: string[], date: string | null) {
  const [s, setS] = useState<{ data: SearchResult | null; loading: boolean; error: string | null }>({ data: null, loading: false, error: null });
  const k = from && date ? `s:${from}:${to.join(',')}:${date}` : '';
  useEffect(() => {
    if (!k) return setS({ data: null, loading: false, error: null });
    let alive = true;
    setS({ data: null, loading: true, error: null });
    once(k, () => api.search(from!, to, date!))
      .then((data) => alive && setS({ data, loading: false, error: null }))
      .catch((e) => alive && setS({ data: null, loading: false, error: e.message }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);
  return s;
}
