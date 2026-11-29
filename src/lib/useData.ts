import { useEffect, useMemo, useState } from 'react';
import type { CalendarResult, ProviderStatus, SearchResult, Trip, WeatherResult } from '../../shared/types';
import { STANDALONE } from './env';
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

/** Tramos (persona, sentido, fecha) que hacen falta para confirmar una combinación de fechas. */
export function legsFor(trip: Trip, keys: string[]) {
  const legs = new Map<string, { from: string; to: string[]; date: string }>();
  for (const key of keys) {
    const [arrive, depart] = key.split('_');
    for (const p of trip.participants) {
      if (isLocal(p, trip)) continue;
      legs.set(`${p.origin}>${arrive}`, { from: p.origin, to: trip.destinations, date: arrive });
      legs.set(`${trip.destinations[0]}>${p.origin}>${depart}`, { from: trip.destinations[0], to: [p.origin], date: depart });
    }
  }
  return [...legs.values()];
}

/**
 * Confirma con búsquedas en vivo las fechas pedidas. Devuelve calendarios con esos días
 * (precio real más bajo) y un set "desde-hasta-fecha" de los tramos ya confirmados.
 */
export function useVerified(trip: Trip, keys: string[]) {
  const legs = useMemo(() => legsFor(trip, keys), [trip, keys]);
  const sig = legs.map((l) => `${l.from}>${l.to.join(',')}>${l.date}`).sort().join('|');
  const [state, setState] = useState<{ sig: string; cals: CalendarResult[]; real: Set<string>; loading: boolean }>({ sig: '', cals: [], real: new Set(), loading: false });

  useEffect(() => {
    if (!legs.length) return;
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    Promise.all(legs.map((l) => once(`s:${l.from}:${l.to.join(',')}:${l.date}`, () => api.search(l.from, l.to, l.date)).catch(() => null))).then((results) => {
      if (!alive) return;
      const byRoute = new Map<string, CalendarResult>();
      const real = new Set<string>();
      results.forEach((r, i) => {
        if (!r || r.provider === 'demo') return;
        const l = legs[i];
        for (const to of l.to) {
          const opts = r.options.filter((o) => (l.to.length > 1 ? o.to === to : true));
          const best = opts.reduce<number | null>((m, o) => (m == null || o.price < m ? o.price : m), null);
          const k = `${l.from}-${to}`;
          const cal = byRoute.get(k) ?? { provider: r.provider, from: l.from, to, days: [] };
          cal.days.push({ date: l.date, price: best, airline: opts[0]?.airlines[0], stops: opts[0]?.stops });
          byRoute.set(k, cal);
          real.add(`${l.from}-${to}-${l.date}`);
        }
      });
      setState({ sig, cals: [...byRoute.values()], real, loading: false });
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  return { ...state, loading: state.loading || (legs.length > 0 && state.sig !== sig), count: legs.length };
}

/** Clima del destino para las fechas del viaje (se pide una sola vez y se comparte). */
export function useWeather(iata: string | undefined, start: string | undefined, end: string | undefined) {
  const [s, setS] = useState<{ data: WeatherResult | null; error: string | null }>({ data: null, error: null });
  const k = iata && start && end ? `wx:${iata}:${start}:${end}` : '';
  useEffect(() => {
    if (!k) return;
    let alive = true;
    setS({ data: null, error: null });
    once(k, () => api.weather(iata!, start!, end!))
      .then((data) => alive && setS({ data, error: null }))
      .catch(() => alive && setS({ data: null, error: STANDALONE ? 'El clima real aparece en la app publicada' : 'No pudimos cargar el clima ahora. Probá de nuevo en un rato' }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);
  return s;
}
