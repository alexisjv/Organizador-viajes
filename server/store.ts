// Persistencia de viajes. Se elige sola según las variables de entorno:
// 1) Supabase (recomendado): SUPABASE_URL + SUPABASE_SECRET_KEY. Base de datos Postgres gratuita.
// 2) Upstash Redis: UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN.
// 3) Archivo JSON en disco (data/trips.json): sirve para correr local o en un VPS. En hostings
//    gratuitos como Render el disco se borra al reiniciar, así que ahí conviene 1) o 2).
import fs from 'node:fs';
import path from 'node:path';
import type { Trip } from '../shared/types';
import { applyAction, normalizeTrip, type TripAction } from '../shared/actions';

// Se aceptan los nombres más comunes, por si se cargaron con otro nombre en el hosting.
const env = (...names: string[]) => names.map((n) => process.env[n]?.trim()).find(Boolean);
const SB_URL = env('SUPABASE_URL', 'SUPABASE_PROJECT_URL')?.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
const SB_KEY = env('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SERVICE_KEY', 'SUPABASE_KEY');
const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/, '');
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
export const storeKind: 'supabase' | 'upstash' | 'archivo' = SB_URL && SB_KEY ? 'supabase' : REDIS_URL && REDIS_TOKEN ? 'upstash' : 'archivo';

// ── Supabase (API REST de la tabla "trips") ──────────────────────────────────
async function supabase(method: 'GET' | 'POST' | 'DELETE', query: string, body?: unknown): Promise<unknown> {
  const headers: Record<string, string> = { apikey: SB_KEY!, 'Content-Type': 'application/json' };
  // Las claves viejas (service_role) son JWT y también van como Bearer; las nuevas (sb_secret_...) sólo en apikey.
  if (SB_KEY!.startsWith('eyJ')) headers.Authorization = `Bearer ${SB_KEY}`;
  if (method === 'POST') headers.Prefer = 'resolution=merge-duplicates,return=minimal';
  const res = await fetch(`${SB_URL}/rest/v1/trips${query}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) {
    const text = await res.text();
    let msg = text.slice(0, 200);
    try { msg = JSON.parse(text).message ?? msg; } catch { /* texto plano */ }
    throw new Error(`Supabase (${res.status}): ${msg}`);
  }
  return method === 'GET' ? res.json() : null;
}

// ── Upstash ──────────────────────────────────────────────────────────────────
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

// ── Archivo ──────────────────────────────────────────────────────────────────
const FILE = path.resolve(process.env.DATA_FILE ?? 'data/trips.json');
let trips: Record<string, Trip> = {};
if (storeKind === 'archivo') {
  try {
    trips = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch { /* primera ejecución */ }
}

let writing = Promise.resolve();
async function persist(t: Trip) {
  if (storeKind === 'supabase') {
    await supabase('POST', '', { id: t.id, data: t, updated_at: new Date().toISOString() });
    return;
  }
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

async function loadRemote(id: string): Promise<Trip | undefined> {
  if (storeKind === 'supabase') {
    const rows = (await supabase('GET', `?id=eq.${encodeURIComponent(id)}&select=data`)) as { data: Trip }[];
    return rows[0]?.data;
  }
  if (storeKind === 'upstash') {
    const raw = await redis<string | null>(['GET', `trip:${id}`]);
    return raw ? JSON.parse(raw) : undefined;
  }
  return undefined;
}

export async function getTrip(id: string): Promise<Trip | undefined> {
  if (trips[id]) return normalizeTrip(trips[id]);
  const t = await loadRemote(id);
  if (!t) return undefined;
  trips[id] = normalizeTrip(t);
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
  if (storeKind === 'supabase') await supabase('DELETE', `?id=eq.${encodeURIComponent(id)}`);
  else if (storeKind === 'upstash') await redis(['DEL', `trip:${id}`]);
  else await persist({ id } as Trip);
}

/** Chequeo de salud: confirma que la base responde (para el diagnóstico de /api/providers). */
export async function storageHealth() {
  // Sólo NOMBRES de variables (nunca valores), para diagnosticar una configuración incompleta.
  const seen = Object.keys(process.env).filter((k) => /SUPABASE|UPSTASH/i.test(k)).sort();
  const hint =
    storeKind !== 'archivo' ? undefined
    : seen.length === 0 ? 'El servidor no ve ninguna variable de Supabase: revisá que estén guardadas en este servicio y que se haya reiniciado.'
    : !SB_URL ? 'Falta SUPABASE_URL (o está vacía).'
    : !SB_KEY ? 'Falta la clave: SUPABASE_SECRET_KEY (o está vacía).'
    : undefined;
  try {
    if (storeKind === 'supabase') await supabase('GET', '?select=id&limit=1');
    else if (storeKind === 'upstash') await redis(['PING']);
    return { kind: storeKind, ok: true, variables: seen, hint };
  } catch (e) {
    return { kind: storeKind, ok: false, error: (e as Error).message, variables: seen, hint };
  }
}
