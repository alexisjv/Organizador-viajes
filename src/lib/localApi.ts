// Versión 100% en el navegador (modo "standalone"): sin servidor, con precios del modo demo
// y los viajes guardados en este dispositivo. Se usa para la vista previa que corre en un
// celular sin instalar nada. La app completa usa `api.ts` contra el servidor.
import { customAlphabet } from 'nanoid';
import { applyAction, defaultChecklist, normalizeTrip, type TripAction } from '../../shared/actions';
import { addDays } from '../../shared/matching';
import type { ProviderStatus, Trip, WeatherResult } from '../../shared/types';
import type { PlanResult } from '../../shared/planner';
import { demoCalendar, demoSearch } from '../../server/providers/demo';

const newId = customAlphabet('23456789abcdefghjkmnpqrstuvwxyz', 10);
const KEY = 'rc:local-trips';
let mem: Record<string, Trip> | null = null;

function load(): Record<string, Trip> {
  if (mem) return mem;
  try {
    mem = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    mem = {};
  }
  return mem!;
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(mem));
  } catch {
    /* sin storage: queda en memoria */
  }
}

const listeners = new Map<string, Set<(t: Trip) => void>>();
export function subscribeLocal(id: string, fn: (t: Trip) => void) {
  const s = listeners.get(id) ?? new Set();
  s.add(fn);
  listeners.set(id, s);
  return () => s.delete(fn);
}

const FIXED_HOLIDAYS: [string, string][] = [
  ['01-01', 'Año Nuevo'], ['03-24', 'Día de la Memoria'], ['04-02', 'Día del Veterano y de los Caídos en Malvinas'],
  ['05-01', 'Día del Trabajador'], ['05-25', 'Revolución de Mayo'], ['06-20', 'Paso a la Inmortalidad de Belgrano'],
  ['07-09', 'Día de la Independencia'], ['12-08', 'Inmaculada Concepción'], ['12-25', 'Navidad'],
];

const tick = () => new Promise((r) => setTimeout(r, 250 + Math.random() * 350));

export const localApi = {
  providers: async (): Promise<ProviderStatus> => ({
    active: 'demo',
    available: [{ id: 'demo', label: 'Modo demo', configured: true, realtime: false, description: 'Precios estimados.' }],
  }),
  holidays: async (years: number[]) => years.flatMap((y) => FIXED_HOLIDAYS.map(([md, name]) => ({ date: `${y}-${md}`, name, type: 'inamovible' }))),
  search: async (from: string, to: string[], date: string) => {
    await tick();
    const rs = to.map((t) => demoSearch(from, t, date));
    return { ...rs[0], options: rs.flatMap((r) => r.options).sort((a, b) => a.price - b.price) };
  },
  calendar: async (from: string, to: string, start: string, end: string) => {
    await tick();
    return demoCalendar(from, to, start, end);
  },
  bookingOptions: async (): Promise<{ seller: string; price?: number; url: string; postData?: string }[]> => {
    throw new Error('Disponible con la clave de SerpApi en la versión con servidor');
  },
  weather: async (): Promise<WeatherResult> => {
    throw new Error('El clima real aparece en la app publicada');
  },
  assistant: async (): Promise<PlanResult> => {
    throw new Error('El asistente con IA funciona en la app publicada (necesita el servidor).');
  },
  createTrip: async (t: Partial<Trip>) => {
    const now = new Date().toISOString();
    const trip: Trip = {
      id: newId(), name: t.name ?? 'Viaje', emoji: t.emoji ?? '✈️', purpose: t.purpose ?? 'ocio',
      destinationProvince: t.destinationProvince ?? '', destinations: t.destinations ?? [],
      windowStart: t.windowStart!, windowEnd: t.windowEnd!, nights: t.nights ?? 3, flexibleNights: t.flexibleNights ?? 0,
      arrivalTarget: t.arrivalTarget, participants: [], votes: [], expenses: [], checklist: defaultChecklist(t.purpose ?? 'ocio'), activities: [], packing: [],
      createdAt: now, updatedAt: now,
    };
    load()[trip.id] = trip;
    save();
    return trip;
  },
  restoreTrip: async (t: Trip) => {
    load()[t.id] = load()[t.id] ?? t;
    save();
    return load()[t.id];
  },
  getTrip: async (id: string) => {
    const t = load()[id];
    if (!t) throw new Error('Viaje no encontrado');
    return normalizeTrip(t);
  },
  act: async (id: string, a: TripAction) => {
    const t = load()[id];
    if (!t) throw new Error('Viaje no encontrado');
    const next = applyAction(t, a);
    load()[id] = next;
    save();
    for (const fn of listeners.get(id) ?? []) fn(next);
    return next;
  },
};

/** Viaje de ejemplo para que la vista previa abra con algo para mirar. */
export async function ensureExampleTrip(): Promise<string> {
  const existing = Object.values(load()).find((t) => t.name.startsWith('Ejemplo'));
  if (existing) return existing.id;
  const start = addDays(new Date().toISOString().slice(0, 10), 30);
  const t = await localApi.createTrip({
    name: 'Ejemplo · Kickoff en Bariloche', emoji: '🏔️', purpose: 'trabajo', destinationProvince: 'Río Negro',
    destinations: ['BRC'], windowStart: start, windowEnd: addDays(start, 18), nights: 3, flexibleNights: 1, arrivalTarget: '14:00',
  });
  const people: [string, string, string][] = [['a', 'Lucía', 'COR'], ['b', 'Martín', 'SLA'], ['c', 'Sofía', 'AEP'], ['d', 'Juan', 'USH'], ['e', 'Carla', 'MDZ']];
  for (const [pid, name, origin] of people) await localApi.act(t.id, { type: 'addParticipant', participant: { id: pid, name, origin } });
  await localApi.act(t.id, { type: 'updateParticipant', id: 'b', patch: { unavailable: [addDays(start, 8), addDays(start, 9)], budget: 260000 } });
  return t.id;
}
