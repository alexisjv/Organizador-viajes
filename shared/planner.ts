// Planificador del asistente: a partir de lo que la persona contó (días libres, ventana,
// duración), arma las mejores "ventanas" de viaje combinando fines de semana y feriados.
import { addDays, dateRange, isWeekend } from './matching';
import type { FlightOption } from './types';

export interface TripIntent {
  origins: string[]; // IATA de salida (una o varias personas)
  destinations: string[]; // IATA elegidos; vacío = "me da igual"
  destinationIdeas: string[]; // sugerencias de la IA si el destino está abierto
  windowStart: string; // YYYY-MM-DD
  windowEnd: string;
  daysOff: number | null; // días hábiles que se puede tomar
  tripDays: number | null; // duración fija del viaje en días (si la pidió)
  travelers: number;
  budget: number | null; // tope por persona ida+vuelta, ARS
  purpose: 'trabajo' | 'ocio';
  summary: string; // "Entendí: ..." en una oración
  missing: string[]; // preguntas si falta algo indispensable
}

export interface TravelWindow {
  start: string; // día de ida
  end: string; // día de vuelta
  days: number; // días de viaje (inclusive)
  workdaysUsed: number; // días hábiles que hay que pedirse
  holidays: string[]; // feriados que caen adentro
}

const workdays = (days: string[], hol: Set<string>) => days.filter((d) => !isWeekend(d) && !hol.has(d)).length;

/**
 * Ventanas candidatas.
 * - Con `tripDays`: todas las de esa duración, priorizando las que gastan menos días hábiles.
 * - Con `daysOff`: para cada día de inicio, la ventana más larga posible sin pasarse de esos días
 *   hábiles (así 3 días + finde + feriado se convierten en 6 días de viaje).
 * - Sin ninguno: escapadas de 3 días aprovechando fines de semana.
 */
export function planWindows(intent: Pick<TripIntent, 'windowStart' | 'windowEnd' | 'daysOff' | 'tripDays'>, holidays: Set<string>, limit = 8): TravelWindow[] {
  const all = dateRange(intent.windowStart, intent.windowEnd);
  const out: TravelWindow[] = [];
  const mk = (start: string, end: string): TravelWindow => {
    const span = dateRange(start, end);
    return { start, end, days: span.length, workdaysUsed: workdays(span, holidays), holidays: span.filter((d) => holidays.has(d)) };
  };

  if (intent.tripDays && intent.tripDays >= 1) {
    for (const s of all) {
      const e = addDays(s, intent.tripDays - 1);
      if (e > intent.windowEnd) break;
      const w = mk(s, e);
      if (intent.daysOff == null || w.workdaysUsed <= intent.daysOff) out.push(w);
    }
    out.sort((a, b) => a.workdaysUsed - b.workdaysUsed || b.holidays.length - a.holidays.length || a.start.localeCompare(b.start));
  } else {
    const budget = intent.daysOff ?? 1; // sin dato: un día hábil (finde largo)
    for (const s of all) {
      let e = s;
      if (workdays([s], holidays) > budget) continue;
      while (true) {
        const next = addDays(e, 1);
        if (next > intent.windowEnd) break;
        if (workdays(dateRange(s, next), holidays) > budget) break;
        e = next;
      }
      if (e > s) out.push(mk(s, e));
    }
    // Más días de viaje primero; a igualdad, los que gastan menos días hábiles.
    out.sort((a, b) => b.days - a.days || a.workdaysUsed - b.workdaysUsed || a.start.localeCompare(b.start));
  }

  // Quitar ventanas casi iguales (que se superponen más de la mitad con una mejor).
  const picked: TravelWindow[] = [];
  for (const w of out) {
    const overlaps = picked.some((p) => {
      const s = w.start > p.start ? w.start : p.start;
      const e = w.end < p.end ? w.end : p.end;
      return s <= e && dateRange(s, e).length > Math.min(w.days, p.days) / 2;
    });
    if (!overlaps) picked.push(w);
    if (picked.length >= limit) break;
  }
  return picked;
}

// Resultado del asistente (lo comparten el servidor y la pantalla).
export interface PlanLeg {
  origin: string;
  ida: FlightOption | null;
  vuelta: FlightOption | null;
  total: number | null;
}

export interface PlanOption {
  window: TravelWindow;
  destination: string;
  legs: PlanLeg[];
  total: number | null; // suma de todas las personas
  perPerson: number | null; // promedio
  real: boolean; // precios confirmados con búsqueda en vivo
}

export interface PlanResult {
  intent: TripIntent;
  options: PlanOption[];
  searches: number;
  note?: string;
}

