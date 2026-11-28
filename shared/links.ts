// Generadores de links de compra / búsqueda. No requieren claves: llevan al usuario a la
// búsqueda ya armada (origen, destino, fecha, pasajeros) en el sitio oficial o metabuscador.

export interface BookingLink {
  id: string;
  label: string;
  kind: 'aerolinea' | 'metabuscador' | 'agencia';
  url: string;
  hint?: string;
}

const ymd = (d: string) => d.replaceAll('-', ''); // 20261210
const yymmdd = (d: string) => d.slice(2).replaceAll('-', ''); // 261210
const ddmm = (d: string) => d.slice(8, 10) + d.slice(5, 7); // 1012

export interface LinkQuery {
  from: string;
  to: string;
  date: string; // ida
  returnDate?: string; // si se omite → solo ida
  adults?: number;
}

export function googleFlightsUrl(q: LinkQuery) {
  const text = q.returnDate
    ? `Flights to ${q.to} from ${q.from} on ${q.date} through ${q.returnDate}`
    : `Flights to ${q.to} from ${q.from} on ${q.date} oneway`;
  const pax = (q.adults ?? 1) > 1 ? ` for ${q.adults} adults` : '';
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(text + pax)}&curr=ARS&hl=es-419&gl=AR`;
}

export function skyscannerUrl(q: LinkQuery) {
  const base = `https://www.skyscanner.com.ar/transporte/vuelos/${q.from.toLowerCase()}/${q.to.toLowerCase()}/${yymmdd(q.date)}/`;
  return `${base}${q.returnDate ? yymmdd(q.returnDate) + '/' : ''}?adultsv2=${q.adults ?? 1}&cabinclass=economy&rtn=${q.returnDate ? 1 : 0}`;
}

export function kayakUrl(q: LinkQuery) {
  return `https://www.kayak.com.ar/flights/${q.from}-${q.to}/${q.date}${q.returnDate ? '/' + q.returnDate : ''}/${q.adults ?? 1}adults?sort=price_a`;
}

export function despegarUrl(q: LinkQuery) {
  const a = q.adults ?? 1;
  return q.returnDate
    ? `https://www.despegar.com.ar/shop/flights/results/roundtrip/${q.from}/${q.to}/${q.date}/${q.returnDate}/${a}/0/0`
    : `https://www.despegar.com.ar/shop/flights/results/oneway/${q.from}/${q.to}/${q.date}/${a}/0/0`;
}

export function aviasalesUrl(q: LinkQuery, marker?: string) {
  const path = `${q.from}${ddmm(q.date)}${q.to}${q.returnDate ? ddmm(q.returnDate) : ''}${q.adults ?? 1}`;
  return `https://www.aviasales.com/search/${path}${marker ? `?marker=${encodeURIComponent(marker)}` : ''}`;
}

export function aerolineasUrl(q: LinkQuery) {
  const p = new URLSearchParams({
    adt: String(q.adults ?? 1),
    inf: '0',
    chd: '0',
    flexDates: 'false',
    cabinClass: 'Economy',
    flightType: q.returnDate ? 'ROUND_TRIP' : 'ONE_WAY',
  });
  p.append('leg', `${q.from}-${q.to}-${ymd(q.date)}`);
  if (q.returnDate) p.append('leg', `${q.to}-${q.from}-${ymd(q.returnDate)}`);
  return `https://www.aerolineas.com.ar/flights-offers?${p.toString()}`;
}

export function flybondiUrl(q: LinkQuery) {
  const p = new URLSearchParams({
    adults: String(q.adults ?? 1),
    children: '0',
    infants: '0',
    currency: 'ARS',
    departureDate: q.date,
    fromCityCode: q.from,
    toCityCode: q.to,
  });
  if (q.returnDate) p.set('returnDate', q.returnDate);
  return `https://flybondi.com/ar/search/results?${p.toString()}`;
}

export function jetsmartUrl() {
  // JetSMART no expone un deep-link público estable: se abre la home argentina con el buscador.
  return 'https://jetsmart.com/ar/es/';
}

export type AirlineKey = 'aerolineas' | 'flybondi' | 'jetsmart' | 'otra';

export function airlineKey(name: string): AirlineKey {
  const n = name.toLowerCase();
  if (n.includes('aerol') || n === 'ar' || n.includes('austral')) return 'aerolineas';
  if (n.includes('flybondi') || n === 'fo') return 'flybondi';
  if (n.includes('jetsmart') || n === 'ja' || n === 'wj') return 'jetsmart';
  return 'otra';
}

export function airlineDirectLink(airline: string, q: LinkQuery): BookingLink | null {
  switch (airlineKey(airline)) {
    case 'aerolineas':
      return { id: 'ar', label: 'Aerolíneas Argentinas', kind: 'aerolinea', url: aerolineasUrl(q), hint: 'Sitio oficial · búsqueda precargada' };
    case 'flybondi':
      return { id: 'fo', label: 'Flybondi', kind: 'aerolinea', url: flybondiUrl(q), hint: 'Sitio oficial · búsqueda precargada' };
    case 'jetsmart':
      return { id: 'ja', label: 'JetSMART', kind: 'aerolinea', url: jetsmartUrl(), hint: 'Sitio oficial · completá origen y fecha' };
    default:
      return null;
  }
}

/** Todos los links útiles para una búsqueda, con la aerolínea oficial primero si se conoce. */
export function bookingLinks(q: LinkQuery, airlines: string[] = [], marker?: string): BookingLink[] {
  const direct = Array.from(new Set(airlines.map(airlineKey)))
    .map((k) => airlineDirectLink(k === 'aerolineas' ? 'aerolineas' : k, q))
    .filter((x): x is BookingLink => !!x);
  return [
    ...direct,
    { id: 'gf', label: 'Google Flights', kind: 'metabuscador', url: googleFlightsUrl(q), hint: 'Compara todas las aerolíneas' },
    { id: 'sky', label: 'Skyscanner', kind: 'metabuscador', url: skyscannerUrl(q) },
    { id: 'kayak', label: 'Kayak', kind: 'metabuscador', url: kayakUrl(q) },
    { id: 'avs', label: 'Aviasales', kind: 'metabuscador', url: aviasalesUrl(q, marker) },
    { id: 'desp', label: 'Despegar', kind: 'agencia', url: despegarUrl(q), hint: 'Cuotas con tarjetas argentinas' },
  ];
}
