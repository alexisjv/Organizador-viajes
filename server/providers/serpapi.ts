// SerpApi · Google Flights (https://serpapi.com/google-flights-api)
// Datos en tiempo real tal cual los muestra Google Flights, que en Argentina incluye a
// Aerolíneas Argentinas, Flybondi, JetSMART y Andes. Es la fuente principal recomendada.
import type { FlightOption, SearchResult, Segment } from '../../shared/types';
import { fetchJson } from '../http';

const BASE = 'https://serpapi.com/search.json';

interface GfAirport { id: string; name?: string; time: string }
interface GfLeg {
  departure_airport: GfAirport;
  arrival_airport: GfAirport;
  duration?: number;
  airline: string;
  airline_logo?: string;
  flight_number?: string;
}
interface GfItinerary {
  flights: GfLeg[];
  layovers?: { duration: number; id: string }[];
  total_duration: number;
  price?: number;
  airline_logo?: string;
  booking_token?: string;
  departure_token?: string;
}
interface GfResponse {
  error?: string;
  best_flights?: GfItinerary[];
  other_flights?: GfItinerary[];
  price_insights?: { lowest_price?: number; price_level?: string; typical_price_range?: [number, number] };
  search_metadata?: { google_flights_url?: string };
}

const toIso = (t: string) => t.replace(' ', 'T'); // "2026-12-10 07:35" → "2026-12-10T07:35"

export async function serpapiSearch(key: string, from: string, to: string, date: string, adults = 1): Promise<SearchResult> {
  const params = new URLSearchParams({
    engine: 'google_flights',
    departure_id: from,
    arrival_id: to,
    outbound_date: date,
    type: '2', // solo ida: buscamos ida y vuelta por separado porque cada uno vuelve a su provincia
    currency: 'ARS',
    hl: 'es',
    gl: 'ar',
    adults: String(adults),
    api_key: key,
  });
  const data = await fetchJson<GfResponse>(`${BASE}?${params}`);
  if (data.error) {
    // "Google Flights hasn't returned any results" no es un error real: simplemente no hay vuelos.
    if (/no results|hasn't returned/i.test(data.error)) return { provider: 'serpapi', options: [], note: 'Sin vuelos para esa fecha' };
    throw new Error(`SerpApi: ${data.error}`);
  }
  const now = new Date().toISOString();
  const all = [...(data.best_flights ?? []), ...(data.other_flights ?? [])];
  const options: FlightOption[] = all
    .filter((it) => it.price != null && it.flights?.length)
    .map((it, i) => {
      const segments: Segment[] = it.flights.map((f) => ({
        from: f.departure_airport.id,
        to: f.arrival_airport.id,
        departure: toIso(f.departure_airport.time),
        arrival: toIso(f.arrival_airport.time),
        airline: f.airline,
        flightNumber: f.flight_number,
        durationMin: f.duration,
      }));
      return {
        id: `serp-${from}-${to}-${date}-${i}`,
        provider: 'serpapi',
        from: segments[0].from,
        to: segments[segments.length - 1].to,
        date,
        price: it.price!,
        currency: 'ARS',
        airlines: Array.from(new Set(segments.map((s) => s.airline))),
        airlineLogo: it.airline_logo ?? it.flights[0].airline_logo,
        departure: segments[0].departure,
        arrival: segments[segments.length - 1].arrival,
        durationMin: it.total_duration,
        stops: segments.length - 1,
        segments,
        bookingToken: it.booking_token,
        fetchedAt: now,
      } satisfies FlightOption;
    });
  options.sort((a, b) => a.price - b.price);
  const lvl = data.price_insights?.price_level;
  return {
    provider: 'serpapi',
    options,
    priceLevel: lvl === 'low' || lvl === 'high' || lvl === 'typical' ? lvl : undefined,
    typicalRange: data.price_insights?.typical_price_range,
    sourceUrl: data.search_metadata?.google_flights_url,
  };
}

interface BookingOptionsResponse {
  error?: string;
  booking_options?: {
    together?: {
      book_with?: string;
      price?: number;
      booking_request?: { url: string; post_data?: string };
    };
  }[];
}

/** Opciones de compra de un itinerario (aerolínea / agencias) usando el booking_token. */
export async function serpapiBookingOptions(key: string, token: string, from: string, to: string, date: string) {
  const params = new URLSearchParams({
    engine: 'google_flights',
    departure_id: from,
    arrival_id: to,
    outbound_date: date,
    type: '2',
    currency: 'ARS',
    hl: 'es',
    gl: 'ar',
    booking_token: token,
    api_key: key,
  });
  const data = await fetchJson<BookingOptionsResponse>(`${BASE}?${params}`);
  if (data.error) throw new Error(`SerpApi: ${data.error}`);
  return (data.booking_options ?? [])
    .map((o) => o.together)
    .filter((t): t is NonNullable<typeof t> => !!t?.booking_request?.url)
    .map((t) => ({
      seller: t.book_with ?? 'Vendedor',
      price: t.price,
      url: t.booking_request!.url,
      postData: t.booking_request!.post_data,
    }));
}
