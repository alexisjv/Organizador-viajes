// MODO DEMO — sólo se usa cuando no hay ninguna clave configurada.
// Genera itinerarios PLAUSIBLES (rutas reales vía Aeroparque, aerolíneas que operan cabotaje)
// con precios ESTIMADOS a partir de la distancia. Todo se marca como `estimated: true` y la UI
// lo avisa con claridad. Sirve para probar la app; los links de compra igual son reales.
import { BUENOS_AIRES_GROUP, distanceKm } from '../../shared/airports';
import type { CalendarResult, FlightOption, SearchResult, Segment } from '../../shared/types';
import { dateRange } from '../../shared/matching';

// Rutas interprovinciales directas (sin pasar por Buenos Aires) con operación frecuente.
const DIRECT = new Set([
  'COR-BRC', 'COR-MDZ', 'COR-SLA', 'COR-IGR', 'COR-NQN', 'COR-USH', 'COR-FTE', 'COR-TUC', 'COR-REL', 'COR-CRD',
  'ROS-BRC', 'MDZ-BRC', 'MDZ-SLA', 'MDZ-IGR', 'SLA-IGR', 'TUC-BRC', 'NQN-BRC', 'BRC-FTE', 'USH-FTE', 'MDQ-BRC',
]);
const isDirect = (a: string, b: string) =>
  BUENOS_AIRES_GROUP.includes(a) || BUENOS_AIRES_GROUP.includes(b) || DIRECT.has(`${a}-${b}`) || DIRECT.has(`${b}-${a}`);

function rand(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const AIRLINES = [
  { name: 'Aerolíneas Argentinas', code: 'AR', factor: 1.15 },
  { name: 'Flybondi', code: 'FO', factor: 0.8 },
  { name: 'JetSMART', code: 'WJ', factor: 0.85 },
];

function basePrice(from: string, to: string, date: string) {
  const km = Math.max(250, distanceKm(from, to));
  const dow = new Date(date + 'T12:00:00Z').getUTCDay();
  const weekend = dow === 5 || dow === 0 ? 1.18 : dow === 2 || dow === 3 ? 0.92 : 1;
  const lead = Math.max(0, (Date.parse(date) - Date.now()) / 86_400_000);
  const leadFactor = lead < 7 ? 1.45 : lead < 21 ? 1.15 : lead > 90 ? 0.9 : 1;
  const r = rand(`${from}${to}${date}`)();
  // Calibrado con tarifas reales de cabotaje vistas en Google Flights (nov. 2026, ida, en ARS).
  return (95_000 + km * 140) * weekend * leadFactor * (0.85 + r * 0.35);
}

const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

export function demoSearch(from: string, to: string, date: string): SearchResult {
  const r = rand(`s${from}${to}${date}`);
  const km = distanceKm(from, to);
  const flyMin = Math.round(35 + km / 12);
  const base = basePrice(from, to, date);
  const now = new Date().toISOString();
  const options: FlightOption[] = [];
  const count = 4 + Math.floor(r() * 5);
  for (let i = 0; i < count; i++) {
    const al = AIRLINES[Math.floor(r() * AIRLINES.length)];
    const depMin = 330 + Math.floor(r() * 15) * 60 + [0, 15, 30, 45][Math.floor(r() * 4)];
    const direct = isDirect(from, to) || r() < 0.15;
    const segments: Segment[] = [];
    let total: number;
    if (direct) {
      total = flyMin;
      segments.push({ from, to, departure: `${date}T${hhmm(depMin)}`, arrival: `${date}T${hhmm(depMin + flyMin)}`, airline: al.name, airlineCode: al.code, flightNumber: `${al.code} ${1000 + Math.floor(r() * 8999)}`, durationMin: flyMin });
    } else {
      const l1 = Math.round(35 + distanceKm(from, 'AEP') / 12);
      const l2 = Math.round(35 + distanceKm('AEP', to) / 12);
      const lay = 60 + Math.floor(r() * 5) * 30;
      total = l1 + lay + l2;
      const t1 = depMin + l1;
      const t2 = t1 + lay;
      segments.push({ from, to: 'AEP', departure: `${date}T${hhmm(depMin)}`, arrival: `${date}T${hhmm(t1)}`, airline: al.name, airlineCode: al.code, flightNumber: `${al.code} ${1000 + Math.floor(r() * 8999)}`, durationMin: l1 });
      segments.push({ from: 'AEP', to, departure: `${date}T${hhmm(t2)}`, arrival: `${date}T${hhmm(t2 + l2)}`, airline: al.name, airlineCode: al.code, flightNumber: `${al.code} ${1000 + Math.floor(r() * 8999)}`, durationMin: l2 });
    }
    if (depMin + total >= 24 * 60) continue; // evitamos llegadas al día siguiente en demo
    const price = Math.round((base * al.factor * (direct ? 1 : 1.12) * (0.9 + r() * 0.3)) / 100) * 100;
    options.push({
      id: `demo-${from}-${to}-${date}-${i}`,
      provider: 'demo',
      from,
      to,
      date,
      price,
      currency: 'ARS',
      airlines: [al.name],
      departure: segments[0].departure,
      arrival: segments[segments.length - 1].arrival,
      durationMin: total,
      stops: segments.length - 1,
      segments,
      estimated: true,
      fetchedAt: now,
    });
  }
  options.sort((a, b) => a.price - b.price);
  return { provider: 'demo', options, note: 'MODO DEMO: horarios y precios estimados. Configurá una API para ver datos reales.' };
}

export function demoCalendar(from: string, to: string, start: string, end: string): CalendarResult {
  return {
    provider: 'demo',
    from,
    to,
    days: dateRange(start, end).map((date) => {
      const opts = demoSearch(from, to, date).options;
      const best = opts[0];
      return { date, price: best?.price ?? null, airline: best?.airlines[0], stops: best?.stops };
    }),
    note: 'Estimaciones del modo demo.',
  };
}

