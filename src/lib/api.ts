import type { CalendarResult, ProviderStatus, SearchResult, Trip, WeatherResult } from '../../shared/types';
import type { TripAction } from '../../shared/actions';
import type { PlanResult } from '../../shared/planner';
import { STANDALONE } from './env';
import { localApi } from './localApi';

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

const serverApi = {
  providers: () => req<ProviderStatus>('/api/providers'),
  holidays: (years: number[]) => req<{ date: string; name: string; type: string }[]>(`/api/holidays?years=${years.join(',')}`),
  search: (from: string, to: string[], date: string) =>
    req<SearchResult>(`/api/search?from=${from}&to=${to.join(',')}&date=${date}`),
  calendar: (from: string, to: string, start: string, end: string, deep = false) =>
    req<CalendarResult>(`/api/calendar?from=${from}&to=${to}&start=${start}&end=${end}${deep ? '&deep=1' : ''}`),
  bookingOptions: (token: string, from: string, to: string, date: string) =>
    req<{ seller: string; price?: number; url: string; postData?: string }[]>('/api/booking-options', {
      method: 'POST',
      body: JSON.stringify({ token, from, to, date }),
    }),
  weather: (iata: string, start: string, end: string) => req<WeatherResult>(`/api/weather?iata=${iata}&start=${start}&end=${end}`),
  assistant: (text: string) => req<PlanResult>('/api/assistant', { method: 'POST', body: JSON.stringify({ text }) }),
  createTrip: (t: Partial<Trip>) => req<Trip>('/api/trips', { method: 'POST', body: JSON.stringify(t) }),
  restoreTrip: (t: Trip) => req<Trip>(`/api/trips/${t.id}/restore`, { method: 'POST', body: JSON.stringify(t) }),
  getTrip: (id: string) => req<Trip>(`/api/trips/${id}`),
  act: (id: string, a: TripAction) => req<Trip>(`/api/trips/${id}/actions`, { method: 'POST', body: JSON.stringify(a) }),
};

export const api: typeof serverApi = STANDALONE ? localApi : serverApi;
