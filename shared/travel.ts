// Lógica del "Modo viaje": traslados compartidos, check-in, qué llevar y clima.
import { airlineKey } from './links';
import { airportByIata, BUENOS_AIRES_GROUP } from './airports';
import type { FlightOption, PackingItem, Participant, Trip, WeatherResult } from './types';

const toMin = (iso: string) => Date.parse(iso.slice(0, 16) + ':00Z') / 60_000; // minutos absolutos (hora local tratada como UTC)
export const fmtHM = (min: number) => `${String(Math.floor((((min % 1440) + 1440) % 1440) / 60)).padStart(2, '0')}:${String((((min % 60) + 60) % 60)).padStart(2, '0')}`;

export interface Arrival {
  p: Participant;
  f: FlightOption;
  airport: string;
  at: number; // minutos absolutos de llegada (o salida en la vuelta)
}

export interface TransferGroup {
  airport: string;
  people: Arrival[];
  waitMin: number; // cuánto espera el primero al último
  meetAt: number; // hora de encuentro (llegada del último, o salida del grupo)
}

/**
 * Agrupa a quienes llegan al mismo aeropuerto con poca diferencia, para compartir el traslado.
 * Con `mode = 'vuelta'` agrupa por horario de salida y propone la hora para salir juntos.
 */
export function transferGroups(trip: Trip, mode: 'ida' | 'vuelta', maxGapMin = 90): TransferGroup[] {
  const rows: Arrival[] = [];
  for (const p of trip.participants) {
    const f = p.chosen?.[mode];
    if (!f) continue;
    const airport = mode === 'ida' ? f.to : f.from;
    rows.push({ p, f, airport, at: toMin(mode === 'ida' ? f.arrival : f.departure) });
  }
  const byAirport = new Map<string, Arrival[]>();
  for (const r of rows) byAirport.set(r.airport, [...(byAirport.get(r.airport) ?? []), r]);
  const groups: TransferGroup[] = [];
  for (const [airport, list] of byAirport) {
    list.sort((a, b) => a.at - b.at);
    let cur: Arrival[] = [];
    const flush = () => {
      if (!cur.length) return;
      const first = cur[0].at;
      const last = cur[cur.length - 1].at;
      // Ida: se encuentran cuando llega el último. Vuelta: salen del alojamiento para estar
      // en el aeropuerto 2 h antes del primer vuelo (cabotaje: 1,5–2 h recomendadas).
      groups.push({ airport, people: cur, waitMin: last - first, meetAt: mode === 'ida' ? last : first - 120 });
      cur = [];
    };
    for (const r of list) {
      if (cur.length && r.at - cur[0].at > maxGapMin) flush();
      cur.push(r);
    }
    flush();
  }
  return groups.sort((a, b) => a.meetAt - b.meetAt);
}

// ── Check-in ──────────────────────────────────────────────────────────────────
export interface CheckinInfo {
  airline: string;
  url: string;
  opensHoursBefore: number;
  note: string;
}

export function checkinInfo(airline: string): CheckinInfo {
  switch (airlineKey(airline)) {
    case 'aerolineas':
      return { airline, url: 'https://www.aerolineas.com.ar/check-in', opensHoursBefore: 48, note: 'Se hace en la web o la app, con el código de reserva.' };
    case 'flybondi':
      return { airline, url: 'https://flybondi.com/ar', opensHoursBefore: 48, note: 'Entrá a "Check-in" en la web. Cierra unas 4 h antes; en el aeropuerto puede tener costo.' };
    case 'jetsmart':
      return { airline, url: 'https://jetsmart.com/ar/es/', opensHoursBefore: 48, note: 'Entrá a "Check-in" en la web o la app. Hacerlo en el aeropuerto puede tener costo.' };
    default:
      return { airline, url: `https://www.google.com/search?q=${encodeURIComponent(`check-in online ${airline}`)}`, opensHoursBefore: 48, note: 'Buscá el check-in online en la web de la aerolínea.' };
  }
}

export type CheckinState = 'falta' | 'abierto' | 'cerrado';

/** Estado del check-in de un vuelo en un momento dado (hora local de Argentina). */
export function checkinState(f: FlightOption, nowLocalIso: string): { state: CheckinState; opensAt: string; minutesToOpen: number } {
  const info = checkinInfo(f.airlines[0]);
  const dep = toMin(f.departure);
  const opens = dep - info.opensHoursBefore * 60;
  const now = toMin(nowLocalIso);
  const opensDate = new Date(opens * 60_000).toISOString().slice(0, 16);
  const state: CheckinState = now < opens ? 'falta' : now < dep - 60 ? 'abierto' : 'cerrado';
  return { state, opensAt: opensDate, minutesToOpen: opens - now };
}

/** "Ahora" en hora de Argentina (UTC-3, sin horario de verano) como "YYYY-MM-DDTHH:mm". */
export function nowInArgentina(d = new Date()) {
  return new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 16);
}

// ── Cuenta regresiva ─────────────────────────────────────────────────────────
export function countdown(targetLocalIso: string, nowLocalIso: string) {
  const diff = Math.max(0, toMin(targetLocalIso) - toMin(nowLocalIso));
  return { days: Math.floor(diff / 1440), hours: Math.floor((diff % 1440) / 60), minutes: diff % 60, past: toMin(targetLocalIso) <= toMin(nowLocalIso) };
}

// ── Qué llevar ───────────────────────────────────────────────────────────────
type Seed = [string, PackingItem['category']];

/** Lista sugerida según el destino, la duración, el motivo y (si lo hay) el clima real. */
export function packingSuggestions(trip: Trip, weather: WeatherResult | null, nights: number): Seed[] {
  const out: Seed[] = [
    ['DNI (físico o en Mi Argentina)', 'documentos'],
    ['Tarjeta de embarque en el celular', 'documentos'],
    ['Cargador y cable', 'tecnologia'],
    ['Batería externa', 'tecnologia'],
    ['Remedios personales', 'salud'],
    [`Ropa para ${nights} ${nights === 1 ? 'día' : 'días'}`, 'ropa'],
    ['Cepillo de dientes y neceser (líquidos de hasta 100 ml en el equipaje de mano)', 'salud'],
  ];
  const temps = weather?.days.filter((d) => d.min != null && d.max != null) ?? [];
  const minT = temps.length ? Math.min(...temps.map((d) => d.min!)) : null;
  const maxT = temps.length ? Math.max(...temps.map((d) => d.max!)) : null;
  const rainy = weather?.days.some((d) => (d.rainProb ?? 0) >= 40 || (d.rainMm ?? 0) >= 2) ?? false;
  const region = trip.destinationProvince;
  const cold = minT != null ? minT <= 8 : ['Tierra del Fuego', 'Santa Cruz', 'Chubut', 'Río Negro', 'Neuquén'].includes(region);

  if (cold) out.push(['Campera abrigada', 'ropa'], ['Gorro, guantes y bufanda', 'ropa'], ['Ropa térmica', 'ropa']);
  if (minT != null && minT > 8 && minT <= 14) out.push(['Abrigo liviano para la noche', 'ropa']);
  if (maxT != null && maxT >= 28) out.push(['Protector solar', 'salud'], ['Gorra o sombrero', 'ropa'], ['Botella de agua reutilizable', 'otros']);
  if (rainy) out.push(['Paraguas o campera de lluvia', 'ropa']);
  if (['Misiones', 'Corrientes', 'Chaco', 'Formosa'].includes(region)) out.push(['Repelente de mosquitos', 'salud']);
  if (['Salta', 'Jujuy'].includes(region)) out.push(['Protector solar (en altura el sol pega más)', 'salud']);
  if (trip.purpose === 'trabajo') out.push(['Notebook y cargador', 'trabajo'], ['Ropa para reuniones', 'trabajo'], ['Pedir factura de pasajes y hotel', 'trabajo']);
  else out.push(['Calzado cómodo para caminar', 'ropa'], ['Lentes de sol', 'otros']);
  return out;
}

// ── Clima ────────────────────────────────────────────────────────────────────
/** Ícono y descripción para los códigos de tiempo WMO que usa Open-Meteo. */
export function weatherLabel(code: number | null): { emoji: string; text: string } {
  if (code == null) return { emoji: '❔', text: 'Sin datos' };
  if (code === 0) return { emoji: '☀️', text: 'Despejado' };
  if (code <= 2) return { emoji: '🌤️', text: 'Algo nublado' };
  if (code === 3) return { emoji: '☁️', text: 'Nublado' };
  if (code <= 48) return { emoji: '🌫️', text: 'Niebla' };
  if (code <= 57) return { emoji: '🌦️', text: 'Llovizna' };
  if (code <= 67) return { emoji: '🌧️', text: 'Lluvia' };
  if (code <= 77) return { emoji: '❄️', text: 'Nieve' };
  if (code <= 82) return { emoji: '🌧️', text: 'Chaparrones' };
  if (code <= 86) return { emoji: '🌨️', text: 'Nevadas' };
  return { emoji: '⛈️', text: 'Tormenta' };
}

/** Link de Google Maps para llegar a una dirección (opcionalmente desde el aeropuerto). */
export function directionsUrl(address: string, fromIata?: string) {
  const dest = encodeURIComponent(address);
  const a = fromIata ? airportByIata(fromIata) : undefined;
  const origin = a ? `&origin=${encodeURIComponent(`Aeropuerto ${a.name}, ${a.city}`)}` : '';
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}${origin}`;
}

export const isBuenosAires = (iata: string) => BUENOS_AIRES_GROUP.includes(iata);
