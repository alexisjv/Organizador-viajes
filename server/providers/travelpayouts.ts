// Travelpayouts · Aviasales Data API v3 (https://support.travelpayouts.com/hc/en-us/articles/203956163)
// Precios reales encontrados por usuarios de Aviasales en las últimas 48 h – 7 días (caché).
// Gratis. Ideal para el calendario: una sola llamada devuelve los precios de todo un mes.
import type { CalendarDay, CalendarResult, FlightOption, SearchResult } from '../../shared/types';
import { fetchJson } from '../http';

const BASE = 'https://api.travelpayouts.com/aviasales/v3/prices_for_dates';

interface TpTicket {
  origin: string;
  destination: string;
  origin_airport?: string;
  destination_airport?: string;
  price: number;
  airline: string;
  flight_number?: string | number;
  departure_at: string; // ISO con zona
  transfers: number;
  duration?: number;
  duration_to?: number;
  link: string;
}
interface TpResponse { success: boolean; data: TpTicket[]; currency?: string; error?: string }

const AIRLINE_NAMES: Record<string, string> = {
  AR: 'Aerolíneas Argentinas',
  FO: 'Flybondi',
  WJ: 'JetSMART',
  JA: 'JetSMART',
  OY: 'Andes Líneas Aéreas',
  LA: 'LATAM',
  H2: 'SKY Airline',
  G3: 'GOL',
};
export const airlineName = (code: string) => AIRLINE_NAMES[code] ?? code;

async function query(token: string, from: string, to: string, departureAt: string, marker?: string) {
  const params = new URLSearchParams({
    origin: from,
    destination: to,
    departure_at: departureAt, // YYYY-MM o YYYY-MM-DD
    one_way: 'true',
    direct: 'false',
    currency: 'ars',
    sorting: 'price',
    unique: 'false',
    limit: '1000',
    page: '1',
    market: 'ar',
    token,
  });
  const data = await fetchJson<TpResponse>(`${BASE}?${params}`, { headers: { 'X-Access-Token': token } });
  if (!data.success) throw new Error(`Travelpayouts: ${data.error ?? 'respuesta inválida'}`);
  return data.data.map((t) => ({ ...t, link: `https://www.aviasales.com${t.link}${marker ? `&marker=${marker}` : ''}` }));
}

export async function travelpayoutsCalendar(token: string, from: string, to: string, months: string[], marker?: string): Promise<CalendarResult> {
  const tickets = (await Promise.all(months.map((m) => query(token, from, to, m, marker)))).flat();
  const byDay = new Map<string, CalendarDay>();
  for (const t of tickets) {
    const date = t.departure_at.slice(0, 10);
    const prev = byDay.get(date);
    if (!prev || (prev.price ?? Infinity) > t.price) {
      byDay.set(date, { date, price: t.price, airline: airlineName(t.airline), stops: t.transfers });
    }
  }
  return {
    provider: 'travelpayouts',
    from,
    to,
    days: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
    note: 'Precios reales cacheados por Aviasales (últimos días); pueden variar al momento de comprar.',
  };
}

export async function travelpayoutsSearch(token: string, from: string, to: string, date: string, marker?: string): Promise<SearchResult> {
  const tickets = await query(token, from, to, date, marker);
  const now = new Date().toISOString();
  const options: FlightOption[] = tickets.map((t, i) => {
    const dur = t.duration_to ?? t.duration ?? 0;
    const dep = t.departure_at.slice(0, 16);
    const arr = new Date(new Date(t.departure_at).getTime() + dur * 60_000);
    // La hora de llegada se calcula en la zona del vuelo (Argentina = UTC-3 sin horario de verano).
    const arrLocal = new Date(arr.getTime() - 3 * 3600_000).toISOString().slice(0, 16);
    const airline = airlineName(t.airline);
    return {
      id: `tp-${from}-${to}-${date}-${i}`,
      provider: 'travelpayouts',
      from: t.origin_airport ?? from,
      to: t.destination_airport ?? to,
      date,
      price: t.price,
      currency: 'ARS',
      airlines: [airline],
      departure: dep,
      arrival: arrLocal,
      durationMin: dur,
      stops: t.transfers,
      segments: [{ from: t.origin_airport ?? from, to: t.destination_airport ?? to, departure: dep, arrival: arrLocal, airline, airlineCode: t.airline, flightNumber: t.flight_number ? `${t.airline} ${t.flight_number}` : undefined }],
      bookingUrl: t.link,
      estimated: true,
      fetchedAt: now,
    };
  });
  return { provider: 'travelpayouts', options, note: 'Precio visto recientemente en Aviasales (caché); confirmalo en el link.' };
}
