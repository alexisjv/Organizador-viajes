// Persistencia simple en un archivo JSON (sin base de datos). Suficiente para equipos chicos;
// para producción se puede reemplazar por SQLite/Postgres manteniendo esta misma interfaz.
import fs from 'node:fs';
import path from 'node:path';
import type { Trip } from '../shared/types';
import { applyAction, type TripAction } from '../shared/actions';

const FILE = path.resolve(process.env.DATA_FILE ?? 'data/trips.json');
let trips: Record<string, Trip> = {};
try {
  trips = JSON.parse(fs.readFileSync(FILE, 'utf8'));
} catch { /* primera ejecución */ }

let writing = Promise.resolve();
function persist() {
  const snapshot = JSON.stringify(trips, null, 2);
  writing = writing.then(async () => {
    await fs.promises.mkdir(path.dirname(FILE), { recursive: true });
    const tmp = FILE + '.tmp';
    await fs.promises.writeFile(tmp, snapshot);
    await fs.promises.rename(tmp, FILE);
  }).catch((e) => console.error('No se pudo guardar', e));
}

export const getTrip = (id: string) => trips[id];

export function createTrip(trip: Trip) {
  trips[trip.id] = trip;
  persist();
  return trip;
}

export function dispatch(id: string, action: TripAction) {
  const t = trips[id];
  if (!t) return undefined;
  trips[id] = applyAction(t, action);
  persist();
  return trips[id];
}

export function deleteTrip(id: string) {
  delete trips[id];
  persist();
}
