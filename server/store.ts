// Persistencia de viajes.
// - Por defecto: archivo JSON en disco (data/trips.json). Ideal para correr local o en un VPS.
// - Si hay UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN: Redis de Upstash (plan gratis).
//   Es lo recomendado en hostings gratuitos como Render, donde el disco se borra al reiniciar.
import fs from 'node:fs';
import path from 'node:path';
import type { Trip } from '../shared/types';
import { applyAction, normalizeTrip, type TripAction } from '../shared/actions';

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/, '');
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
export const storeKind = REDIS_URL && REDIS_TOKEN ? 'upstash' : 'archivo';

async function redis<T>(cmd: (string | number)[]): Promise<T> {
  const res = await fetch(REDIS_URL!, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const body = (await res.json()) as { result?: T; error?: string };
  if (!res.ok || body.error) throw new Error(`Upstash: ${body.error ?? res.status}`);
  return body.result as T;
}

const FILE = path.resolve(process.env.DATA_FILE ?? 'data/trips.json');
let trips: Record<string, Trip> = {};
if (storeKind === 'archivo') {
  try {
    trips = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch { /* primera ejecución */ }
}

let writing = Promise.resolve();
async function persist(t: Trip) {
  if (storeKind === 'upstash') {
    // Los viajes vencen solos 120 días después de su última modificación.
    await redis(['SET', `trip:${t.id}`, JSON.stringify(t), 'EX', 120 * 86400]);
    return;
  }
  const snapshot = JSON.stringify(trips, null, 2);
  writing = writing.then(async () => {
    await fs.promises.mkdir(path.dirname(FILE), { recursive: true });
    const tmp = FILE + '.tmp';
    await fs.promises.writeFile(tmp, snapshot);
    await fs.promises.rename(tmp, FILE);
  }).catch((e) => console.error('No se pudo guardar', e));
}

export async function getTrip(id: string): Promise<Trip | undefined> {
  if (trips[id]) return normalizeTrip(trips[id]);
  if (storeKind !== 'upstash') return undefined;
  const raw = await redis<string | null>(['GET', `trip:${id}`]);
  if (!raw) return undefined;
  trips[id] = normalizeTrip(JSON.parse(raw));
  return trips[id];
}

export async function createTrip(trip: Trip) {
  trips[trip.id] = trip;
  await persist(trip);
  return trip;
}

// Las acciones de un mismo viaje se aplican en fila para que no se pisen.
const queues = new Map<string, Promise<unknown>>();
export function dispatch(id: string, action: TripAction): Promise<Trip | undefined> {
  const run = (queues.get(id) ?? Promise.resolve()).then(async () => {
    const t = await getTrip(id);
    if (!t) return undefined;
    trips[id] = applyAction(t, action);
    await persist(trips[id]);
    return trips[id];
  });
  queues.set(id, run.catch(() => {}));
  return run;
}

export async function deleteTrip(id: string) {
  delete trips[id];
  if (storeKind === 'upstash') await redis(['DEL', `trip:${id}`]);
  else await persist({ id } as Trip);
}
