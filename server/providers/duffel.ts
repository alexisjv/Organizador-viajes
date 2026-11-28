// Duffel (https://duffel.com/docs/api/offer-requests/create-offer-request)
// Ofertas en tiempo real vía GDS/NDC. Aerolíneas Argentinas está disponible vía Travelport.
// Las low cost (Flybondi, JetSMART) pueden no estar: por eso SerpApi tiene prioridad.
import type { FlightOption, SearchResult, Segment } from '../../shared/types';
import { fetchJson } from '../http';

interface DuffelSegment {
  origin: { iata_code: string };
  destination: { iata_code: string };
  departing_at: string;
  arriving_at: string;
  marketing_carrier: { name: string; iata_code: string };
  marketing_carrier_flight_number: string;
  duration?: string;
}
interface DuffelOffer {
  id: string;
  total_amount: string;
  total_currency: string;
  owner: { name: string; iata_code: string; logo_symbol_url?: string };
  slices: { duration?: string; segments: DuffelSegment[] }[];
}

/** "PT2H15M" → 135 */
export function isoDurationToMin(d?: string) {
  if (!d) return 0;
  const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(d);
  if (!m) return 0;
  return (+(m[1] ?? 0)) * 1440 + (+(m[2] ?? 0)) * 60 + +(m[3] ?? 0);
}

export async function duffelSearch(token: string, from: string, to: string, date: string, adults = 1, usdToArs?: number): Promise<SearchResult> {
  const body = {
    data: {
      slices: [{ origin: from, destination: to, departure_date: date }],
      passengers: Array.from({ length: adults }, () => ({ type: 'adult' })),
      cabin_class: 'economy',
      max_connections: 1,
    },
  };
  const res = await fetchJson<{ data: { offers: DuffelOffer[] } }>(
    'https://api.duffel.com/air/offer_requests?return_offers=true&supplier_timeout=15000',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Duffel-Version': 'v2',
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
    },
  );
  const now = new Date().toISOString();
  const options: FlightOption[] = res.data.offers.slice(0, 40).map((o) => {
    const segs = o.slices[0].segments;
    const segments: Segment[] = segs.map((s) => ({
      from: s.origin.iata_code,
      to: s.destination.iata_code,
      departure: s.departing_at.slice(0, 16),
      arrival: s.arriving_at.slice(0, 16),
      airline: s.marketing_carrier.name,
      airlineCode: s.marketing_carrier.iata_code,
      flightNumber: `${s.marketing_carrier.iata_code} ${s.marketing_carrier_flight_number}`,
      durationMin: isoDurationToMin(s.duration),
    }));
    let price = Number(o.total_amount) / adults;
    let currency = o.total_currency;
    if (currency === 'USD' && usdToArs) {
      price = Math.round(price * usdToArs);
      currency = 'ARS';
    }
    return {
      id: `duffel-${o.id}`,
      provider: 'duffel',
      from: segments[0].from,
      to: segments[segments.length - 1].to,
      date,
      price,
      currency,
      airlines: Array.from(new Set(segments.map((s) => s.airline))),
      airlineLogo: o.owner.logo_symbol_url,
      departure: segments[0].departure,
      arrival: segments[segments.length - 1].arrival,
      durationMin: isoDurationToMin(o.slices[0].duration) || segments.reduce((a, s) => a + (s.durationMin ?? 0), 0),
      stops: segments.length - 1,
      segments,
      fetchedAt: now,
    };
  });
  return { provider: 'duffel', options: options.sort((a, b) => a.price - b.price) };
}
