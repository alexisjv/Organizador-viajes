// Clima del destino con Open-Meteo (https://open-meteo.com): gratis, sin clave, datos de
// servicios meteorológicos nacionales. Si el viaje está a más de 15 días, mostramos lo que
// hizo esos mismos días el año pasado (archivo histórico), para darse una idea.
import { airportByIata } from '../shared/airports';
import { addDays, daysBetween } from '../shared/matching';
import type { WeatherResult } from '../shared/types';
import { cached } from './cache';
import { fetchJson } from './http';

interface OmDaily {
  time: string[];
  temperature_2m_max: (number | null)[];
  temperature_2m_min: (number | null)[];
  precipitation_probability_max?: (number | null)[];
  precipitation_sum?: (number | null)[];
  weather_code?: (number | null)[];
}

const shiftYear = (d: string, n: number) => `${+d.slice(0, 4) + n}${d.slice(4)}`;

export async function weather(iata: string, start: string, end: string, today = new Date().toISOString().slice(0, 10)): Promise<WeatherResult> {
  const a = airportByIata(iata);
  if (!a) throw new Error('Aeropuerto desconocido');
  const tz = 'America/Argentina/Buenos_Aires';
  const forecastLimit = addDays(today, 15);
  if (start <= forecastLimit && end >= today) {
    const s = start < today ? today : start;
    const e = end > forecastLimit ? forecastLimit : end;
    return cached(`wx:f:${iata}:${s}:${e}`, async () => {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${a.lat}&longitude=${a.lon}&timezone=${encodeURIComponent(tz)}&start_date=${s}&end_date=${e}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,weather_code`;
      const d = (await fetchJson<{ daily: OmDaily }>(url, {}, 12_000)).daily;
      return {
        kind: 'pronostico',
        source: 'Pronóstico de Open-Meteo',
        days: d.time.map((date, i) => ({ date, max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], rainProb: d.precipitation_probability_max?.[i] ?? null, rainMm: d.precipitation_sum?.[i] ?? null, code: d.weather_code?.[i] ?? null })),
      } satisfies WeatherResult;
    }, 3 * 3600_000);
  }
  // Mismas fechas del año anterior (hasta 10 días para no exagerar).
  const s = shiftYear(start, -1);
  const e = shiftYear(daysBetween(start, end) > 9 ? addDays(start, 9) : end, -1);
  return cached(`wx:h:${iata}:${s}:${e}`, async () => {
    const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${a.lat}&longitude=${a.lon}&timezone=${encodeURIComponent(tz)}&start_date=${s}&end_date=${e}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code`;
    const d = (await fetchJson<{ daily: OmDaily }>(url, {}, 12_000)).daily;
    return {
      kind: 'historico',
      source: 'Open-Meteo, mismas fechas del año pasado',
      days: d.time.map((date, i) => ({ date: shiftYear(date, 1), max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], rainProb: null, rainMm: d.precipitation_sum?.[i] ?? null, code: d.weather_code?.[i] ?? null })),
    } satisfies WeatherResult;
  }, 24 * 3600_000);
}
