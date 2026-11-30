import { useCallback, useEffect, useState } from 'react';
import type { Trip } from '../../shared/types';
import { applyAction, normalizeTrip, type TripAction } from '../../shared/actions';
import { api } from './api';
import { STANDALONE } from './env';
import { subscribeLocal } from './localApi';

// Copia local de cada viaje: si el servidor lo pierde (por ejemplo, al reiniciarse en un
// hosting gratuito), el primero que lo abre lo vuelve a subir y nadie pierde nada.
const copyKey = (id: string) => `rc:trip:${id}`;
export function saveCopy(t: Trip) {
  try {
    localStorage.setItem(copyKey(t.id), JSON.stringify(t));
  } catch {
    /* sin storage */
  }
}
export function readCopy(id: string): Trip | null {
  try {
    const raw = localStorage.getItem(copyKey(id));
    return raw ? normalizeTrip(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

const isNotFound = (e: unknown) => /no encontrado|404/i.test((e as Error)?.message ?? '');

/** Trae el viaje; si el servidor no lo tiene pero hay copia en este dispositivo, lo restaura. */
async function loadOrRestore(id: string): Promise<{ trip: Trip; restored: boolean }> {
  try {
    return { trip: normalizeTrip(await api.getTrip(id)), restored: false };
  } catch (e) {
    const copy = readCopy(id);
    if (!isNotFound(e) || !copy) throw e;
    return { trip: normalizeTrip(await api.restoreTrip(copy)), restored: true };
  }
}

/** Estado del viaje sincronizado en vivo con el resto del grupo (SSE + actualizaciones optimistas). */
export function useTrip(id: string) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [restored, setRestored] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Guardar siempre la última versión en este dispositivo.
  useEffect(() => {
    if (trip && !STANDALONE) saveCopy(trip);
  }, [trip]);

  useEffect(() => {
    let alive = true;
    let es: EventSource | null = null;
    let off: (() => void) | null = null;
    loadOrRestore(id)
      .then(({ trip: t, restored: r }) => {
        if (!alive) return;
        setTrip(t);
        setError(null);
        if (r) setRestored(true);
        if (STANDALONE) {
          setLive(true);
          off = subscribeLocal(id, (x) => setTrip(x));
          return;
        }
        es = new EventSource(`/api/trips/${id}/events`);
        es.onopen = () => setLive(true);
        es.onerror = () => {
          setLive(false);
          // Si el servidor se reinició y perdió el viaje, se vuelve a cargar (y restaurar).
          if (es?.readyState === EventSource.CLOSED) setTimeout(() => alive && setAttempt((n) => n + 1), 3000);
        };
        es.onmessage = (ev) => {
          const x = normalizeTrip(JSON.parse(ev.data) as Trip);
          setTrip((prev) => (!prev || prev.updatedAt <= x.updatedAt ? x : prev));
        };
      })
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
      es?.close();
      off?.();
    };
  }, [id, attempt]);

  const act = useCallback(
    async (a: TripAction) => {
      const before = readCopy(id); // copia SIN esta acción, por si hay que restaurar
      setTrip((prev) => (prev ? applyAction(prev, a) : prev));
      try {
        setTrip(normalizeTrip(await api.act(id, a)));
      } catch (e) {
        // El servidor perdió el viaje: lo restauramos desde la copia y repetimos la acción.
        if (isNotFound(e) && before) {
          try {
            await api.restoreTrip(before);
            setRestored(true);
            setTrip(normalizeTrip(await api.act(id, a)));
            setAttempt((n) => n + 1);
            return;
          } catch {
            /* sigue abajo */
          }
        }
        setError((e as Error).message);
        api.getTrip(id).then((t) => setTrip(normalizeTrip(t))).catch(() => {});
      }
    },
    [id],
  );

  return { trip, error, live, act, restored };
}

// "¿Quién sos?": se recuerda por viaje en este dispositivo.
const meKey = (tripId: string) => `rc:me:${tripId}`;
export function getMe(tripId: string) {
  try {
    return localStorage.getItem(meKey(tripId));
  } catch {
    return null;
  }
}
export function setMe(tripId: string, pid: string | null) {
  try {
    if (pid) localStorage.setItem(meKey(tripId), pid);
    else localStorage.removeItem(meKey(tripId));
  } catch {
    /* sin storage */
  }
}

export interface RecentTrip { id: string; name: string; emoji: string; destination: string; at: string }
export function recentTrips(): RecentTrip[] {
  try {
    return JSON.parse(localStorage.getItem('rc:recent') ?? '[]');
  } catch {
    return [];
  }
}
/** Saca un viaje de la lista "Tus viajes" de este dispositivo (no lo borra para el resto). */
export function forgetTrip(id: string) {
  try {
    localStorage.setItem('rc:recent', JSON.stringify(recentTrips().filter((r) => r.id !== id)));
    localStorage.removeItem(`rc:trip:${id}`);
    localStorage.removeItem(`rc:me:${id}`);
  } catch {
    /* sin storage */
  }
}

export function rememberTrip(t: Trip) {
  try {
    const list = recentTrips().filter((r) => r.id !== t.id);
    list.unshift({ id: t.id, name: t.name, emoji: t.emoji, destination: t.destinationProvince, at: new Date().toISOString() });
    localStorage.setItem('rc:recent', JSON.stringify(list.slice(0, 8)));
  } catch {
    /* sin storage */
  }
}
