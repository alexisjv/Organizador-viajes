import type { FlightOption } from './types';

const minutes = (iso: string) => {
  const day = Date.parse(iso.slice(0, 10) + 'T00:00:00Z') / 60_000;
  return day + +iso.slice(11, 13) * 60 + +iso.slice(14, 16);
};

export interface SyncResult {
  picks: (FlightOption | undefined)[];
  spreadMin: number; // diferencia entre el primero y el último en llegar (o salir)
  total: number;
}

/**
 * Elige un vuelo por persona balanceando precio y sincronía.
 * - En la ida importa que lleguen a horarios parecidos (y antes de `deadline` si existe).
 * - En la vuelta importa que salgan a horarios parecidos (para compartir el traslado al aeropuerto).
 * `pesoPorHora` = cuántos pesos "vale" una hora de diferencia. 0 = sólo precio.
 */
export function syncPick(lists: FlightOption[][], mode: 'arrival' | 'departure', pesoPorHora: number, deadline?: string): SyncResult {
  const key = (f: FlightOption) => minutes(mode === 'arrival' ? f.arrival : f.departure);
  const deadlineMin = (f: FlightOption) => (deadline ? minutes(f.arrival.slice(0, 10) + 'T' + deadline) : Infinity);
  const late = (f: FlightOption) => (mode === 'arrival' && deadline ? Math.max(0, key(f) - deadlineMin(f)) : 0);

  const anchors = Array.from(new Set(lists.flat().map(key)));
  let best: SyncResult = { picks: lists.map((l) => l[0]), spreadMin: 0, total: Infinity };
  if (!anchors.length) return { ...best, total: 0 };

  for (const T of anchors) {
    const picks = lists.map((l) => {
      let pick: FlightOption | undefined;
      let cost = Infinity;
      for (const f of l) {
        const c = f.price + (Math.abs(key(f) - T) / 60) * pesoPorHora + (late(f) / 60) * pesoPorHora * 3;
        if (c < cost) {
          cost = c;
          pick = f;
        }
      }
      return pick;
    });
    const ks = picks.filter(Boolean).map((f) => key(f!));
    const spread = ks.length ? Math.max(...ks) - Math.min(...ks) : 0;
    const price = picks.reduce((a, f) => a + (f?.price ?? 0), 0);
    const lateness = picks.reduce((a, f) => a + (f ? late(f) : 0), 0);
    const total = price + (spread / 60) * pesoPorHora + (lateness / 60) * pesoPorHora * 3;
    if (total < best.total) best = { picks, spreadMin: spread, total };
  }
  return { ...best, total: best.picks.reduce((a, f) => a + (f?.price ?? 0), 0) };
}
