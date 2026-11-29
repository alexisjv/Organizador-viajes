import { useCallback, useEffect, useState } from 'react';
import type { Trip } from '../../shared/types';
import { applyAction, normalizeTrip, type TripAction } from '../../shared/actions';
import { api } from './api';
import { STANDALONE } from './env';
import { subscribeLocal } from './localApi';

/** Estado del viaje sincronizado en vivo con el resto del grupo (SSE + actualizaciones optimistas). */
export function useTrip(id: string) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let alive = true;
    api.getTrip(id).then((t) => alive && setTrip(normalizeTrip(t))).catch((e) => alive && setError(e.message));
    if (STANDALONE) {
      setLive(true);
      const off = subscribeLocal(id, (t) => setTrip(t));
      return () => {
        alive = false;
        off();
      };
    }
    const es = new EventSource(`/api/trips/${id}/events`);
    es.onopen = () => setLive(true);
    es.onerror = () => setLive(false);
    es.onmessage = (ev) => {
      const t = normalizeTrip(JSON.parse(ev.data) as Trip);
      setTrip((prev) => (!prev || prev.updatedAt <= t.updatedAt ? t : prev));
    };
    return () => {
      alive = false;
      es.close();
    };
  }, [id]);

  const act = useCallback(
    async (a: TripAction) => {
      setTrip((prev) => (prev ? applyAction(prev, a) : prev));
      try {
        setTrip(await api.act(id, a));
      } catch (e) {
        setError((e as Error).message);
        api.getTrip(id).then(setTrip).catch(() => {});
      }
    },
    [id],
  );

  return { trip, error, live, act };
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
export function rememberTrip(t: Trip) {
  try {
    const list = recentTrips().filter((r) => r.id !== t.id);
    list.unshift({ id: t.id, name: t.name, emoji: t.emoji, destination: t.destinationProvince, at: new Date().toISOString() });
    localStorage.setItem('rc:recent', JSON.stringify(list.slice(0, 8)));
  } catch {
    /* sin storage */
  }
}
