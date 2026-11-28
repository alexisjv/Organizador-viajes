import { createHash } from 'node:crypto';
import type { CalendarResult, ProviderId, ProviderStatus, SearchResult } from '../../shared/types';
import { dateRange } from '../../shared/matching';
import { cached } from '../cache';
import { usdToArs } from '../holidays';
import { demoCalendar, demoSearch } from './demo';
import { duffelSearch } from './duffel';
import { serpapiBookingOptions, serpapiSearch } from './serpapi';
import { travelpayoutsCalendar, travelpayoutsSearch } from './travelpayouts';

const env = () => ({
  serp: process.env.SERPAPI_KEY?.trim() || '',
  tp: process.env.TRAVELPAYOUTS_TOKEN?.trim() || '',
  marker: process.env.TRAVELPAYOUTS_MARKER?.trim() || undefined,
  duffel: process.env.DUFFEL_TOKEN?.trim() || '',
});

export function providerStatus(): ProviderStatus {
  const e = env();
  const available: ProviderStatus['available'] = [
    { id: 'serpapi', label: 'Google Flights (SerpApi)', configured: !!e.serp, realtime: true, description: 'Tiempo real. Incluye Aerolíneas, Flybondi y JetSMART.' },
    { id: 'duffel', label: 'Duffel', configured: !!e.duffel, realtime: true, description: 'Tiempo real vía GDS/NDC. Aerolíneas Argentinas y otras.' },
    { id: 'travelpayouts', label: 'Aviasales (Travelpayouts)', configured: !!e.tp, realtime: false, description: 'Precios reales recientes (caché). Ideal para calendario.' },
    { id: 'demo', label: 'Modo demo', configured: true, realtime: false, description: 'Precios estimados para probar la app.' },
  ];
  return { active: available.find((p) => p.configured)!.id, available };
}

/** Busca vuelos de un tramo. `to` puede tener varios aeropuertos separados por coma. */
export async function search(from: string, toList: string[], date: string, adults = 1): Promise<SearchResult> {
  const e = env();
  const errors: string[] = [];
  const merge = (rs: SearchResult[]): SearchResult => ({
    ...rs[0],
    options: rs.flatMap((r) => r.options).sort((a, b) => a.price - b.price),
  });

  if (e.serp) {
    try {
      // Google Flights acepta varios aeropuertos separados por coma en un solo request.
      return await cached(`serp:${from}:${toList}:${date}:${adults}`, () => serpapiSearch(e.serp, from, toList.join(','), date, adults));
    } catch (err) {
      errors.push((err as Error).message);
    }
  }
  if (e.duffel) {
    try {
      const rate = await usdToArs();
      return merge(await Promise.all(toList.map((to) => cached(`duffel:${from}:${to}:${date}:${adults}`, () => duffelSearch(e.duffel, from, to, date, adults, rate)))));
    } catch (err) {
      errors.push((err as Error).message);
    }
  }
  if (e.tp) {
    try {
      return merge(await Promise.all(toList.map((to) => cached(`tp:${from}:${to}:${date}`, () => travelpayoutsSearch(e.tp, from, to, date, e.marker)))));
    } catch (err) {
      errors.push((err as Error).message);
    }
  }
  const demo = merge(toList.map((to) => demoSearch(from, to, date)));
  return { ...demo, note: errors.length ? `Las fuentes reales fallaron (${errors.join(' · ')}). Mostrando estimaciones.` : demo.note };
}

const monthsOf = (start: string, end: string) => Array.from(new Set(dateRange(start, end).map((d) => d.slice(0, 7))));

/**
 * Precio mínimo por día para un tramo. Travelpayouts resuelve un mes por llamada (gratis);
 * con SerpApi cuesta 1 búsqueda por día, así que sólo se usa si se pide explícitamente (`deep`).
 */
export async function calendar(from: string, to: string, start: string, end: string, deep = false): Promise<CalendarResult> {
  const e = env();
  const notes: string[] = [];
  if (e.tp) {
    try {
      const r = await cached(`tpcal:${from}:${to}:${start}:${end}`, () => travelpayoutsCalendar(e.tp, from, to, monthsOf(start, end), e.marker));
      const days = r.days.filter((d) => d.date >= start && d.date <= end);
      if (days.length > 0 || !deep) return { ...r, days };
      notes.push('Aviasales no tenía precios recientes para esta ruta');
    } catch (err) {
      notes.push((err as Error).message);
    }
  }
  if (deep && (e.serp || e.duffel)) {
    const dates = dateRange(start, end).slice(0, 31);
    const results = await Promise.all(
      dates.map(async (date) => {
        try {
          const r = await search(from, [to], date);
          const best = r.provider === 'demo' ? undefined : r.options[0];
          return { date, price: best?.price ?? null, airline: best?.airlines[0], stops: best?.stops, provider: r.provider };
        } catch {
          return { date, price: null, provider: 'demo' as ProviderId };
        }
      }),
    );
    return { provider: e.serp ? 'serpapi' : 'duffel', from, to, days: results };
  }
  const d = demoCalendar(from, to, start, end);
  return { ...d, note: [d.note, ...notes].join(' · ') };
}

export async function bookingOptions(token: string, from: string, to: string, date: string) {
  const e = env();
  if (!e.serp) throw new Error('Se necesita SERPAPI_KEY para obtener opciones de compra');
  return cached(`book:${createHash('sha1').update(token).digest('hex')}`, () => serpapiBookingOptions(e.serp, token, from, to, date));
}
