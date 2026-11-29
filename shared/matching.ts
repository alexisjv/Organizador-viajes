import type { CalendarResult, Participant, Trip } from './types';
import { BUENOS_AIRES_GROUP } from './airports';

export interface PersonQuote {
  participantId: string;
  ida: number | null;
  vuelta: number | null;
  idaVia?: string; // aeropuerto de destino usado
  total: number | null;
  overBudget: boolean;
  local: boolean; // vive en el destino
}

export interface DateCombo {
  key: string;
  arrive: string;
  depart: string;
  nights: number;
  quotes: PersonQuote[];
  groupTotal: number; // suma de lo conocido
  missing: number; // cantidad de tramos sin precio
  overBudget: number;
  maxPerson: number;
  score: number; // menor es mejor
  includesHoliday: boolean;
  weekdaysOff: number; // días hábiles que se usan (útil para ocio)
}

export const calKey = (from: string, to: string) => `${from}-${to}`;

export function addDays(date: string, n: number) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86_400_000);
}

export function dateRange(start: string, end: string) {
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

export const isWeekend = (d: string) => {
  const w = new Date(d + 'T12:00:00Z').getUTCDay();
  return w === 0 || w === 6;
};

export function isLocal(p: Participant, trip: Trip) {
  if (trip.destinations.includes(p.origin)) return true;
  // Porteño viajando a Buenos Aires (AEP/EZE indistinto)
  return BUENOS_AIRES_GROUP.includes(p.origin) && trip.destinations.some((d) => BUENOS_AIRES_GROUP.includes(d));
}

type CalIndex = Map<string, Map<string, number>>;

export function indexCalendars(cals: CalendarResult[]): CalIndex {
  const idx: CalIndex = new Map();
  for (const c of cals) {
    const key = calKey(c.from, c.to);
    const m = idx.get(key) ?? new Map<string, number>();
    for (const d of c.days) if (d.price != null) {
      const prev = m.get(d.date);
      if (prev == null || d.price < prev) m.set(d.date, d.price);
    }
    idx.set(key, m);
  }
  return idx;
}

function cheapest(idx: CalIndex, from: string[], to: string[], date: string) {
  let best: { price: number; via: string } | null = null;
  for (const f of from) for (const t of to) {
    const p = idx.get(calKey(f, t))?.get(date);
    if (p != null && (!best || p < best.price)) best = { price: p, via: f === from[0] && from.length === 1 ? t : f };
  }
  return best;
}

export interface MatchOptions {
  holidays?: Set<string>;
  limit?: number;
}

/**
 * Recorre todas las combinaciones (llegada, regreso) dentro de la ventana del viaje y calcula
 * cuánto le sale a cada persona. Ordena por costo grupal, penalizando presupuestos excedidos,
 * tramos sin datos y personas que no pueden en esas fechas.
 */
export function findBestCombos(trip: Trip, cals: CalendarResult[], opts: MatchOptions = {}): DateCombo[] {
  const idx = indexCalendars(cals);
  const holidays = opts.holidays ?? new Set<string>();
  const combos: DateCombo[] = [];
  const minN = Math.max(1, trip.nights - trip.flexibleNights);
  const maxN = trip.nights + trip.flexibleNights;

  for (const arrive of dateRange(trip.windowStart, trip.windowEnd)) {
    for (let n = minN; n <= maxN; n++) {
      const depart = addDays(arrive, n);
      if (depart > trip.windowEnd) break;
      const stay = dateRange(arrive, depart);

      // Si alguien no puede alguno de esos días, la combinación se descarta.
      if (trip.participants.some((p) => stay.some((d) => p.unavailable.includes(d)))) continue;

      const quotes: PersonQuote[] = trip.participants.map((p) => {
        if (isLocal(p, trip)) {
          return { participantId: p.id, ida: 0, vuelta: 0, total: 0, overBudget: false, local: true };
        }
        const ida = cheapest(idx, [p.origin], trip.destinations, arrive);
        const vuelta = cheapest(idx, trip.destinations, [p.origin], depart);
        const total = ida && vuelta ? ida.price + vuelta.price : null;
        return {
          participantId: p.id,
          ida: ida?.price ?? null,
          vuelta: vuelta?.price ?? null,
          idaVia: ida?.via,
          total,
          overBudget: total != null && !!p.budget && total > p.budget,
          local: false,
        };
      });

      const known = quotes.flatMap((q) => [q.ida, q.vuelta]).filter((x): x is number => x != null);
      const missing = quotes.reduce((acc, q) => acc + (q.ida == null ? 1 : 0) + (q.vuelta == null ? 1 : 0), 0);
      const groupTotal = known.reduce((a, b) => a + b, 0);
      const avgLeg = known.length ? groupTotal / known.length : 100_000;
      const overBudget = quotes.filter((q) => q.overBudget).length;
      const maxPerson = Math.max(0, ...quotes.map((q) => q.total ?? 0));
      const weekdaysOff = stay.filter((d) => !isWeekend(d) && !holidays.has(d)).length;

      // Score: costo total + tramos faltantes valuados al promedio x1.5 + penalidad por presupuesto
      // + leve preferencia por cantidad de noches deseada.
      const score =
        groupTotal +
        missing * avgLeg * 1.5 +
        overBudget * avgLeg * 2 +
        Math.abs(n - trip.nights) * avgLeg * 0.15 +
        (trip.purpose === 'ocio' ? weekdaysOff * avgLeg * 0.05 : 0);

      combos.push({
        key: `${arrive}_${depart}`,
        arrive,
        depart,
        nights: n,
        quotes,
        groupTotal,
        missing,
        overBudget,
        maxPerson,
        score,
        includesHoliday: stay.some((d) => holidays.has(d)),
        weekdaysOff,
      });
    }
  }

  combos.sort((a, b) => a.score - b.score);
  return combos.slice(0, opts.limit ?? 30);
}

/** Saldos de gastos compartidos: positivo = le deben, negativo = debe. */
export function balances(trip: Trip) {
  const bal = new Map<string, number>(trip.participants.map((p) => [p.id, 0]));
  for (const e of trip.expenses) {
    const among = e.splitAmong.length ? e.splitAmong : trip.participants.map((p) => p.id);
    const share = e.amount / among.length;
    bal.set(e.paidBy, (bal.get(e.paidBy) ?? 0) + e.amount);
    for (const id of among) bal.set(id, (bal.get(id) ?? 0) - share);
  }
  return bal;
}

/** Transferencias mínimas para saldar deudas (algoritmo greedy). */
export function settle(trip: Trip) {
  const bal = [...balances(trip).entries()].map(([id, v]) => ({ id, v: Math.round(v) }));
  const debtors = bal.filter((b) => b.v < 0).sort((a, b) => a.v - b.v);
  const creditors = bal.filter((b) => b.v > 0).sort((a, b) => b.v - a.v);
  const out: { from: string; to: string; amount: number }[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(-debtors[i].v, creditors[j].v);
    if (amount > 0) out.push({ from: debtors[i].id, to: creditors[j].id, amount });
    debtors[i].v += amount;
    creditors[j].v -= amount;
    if (debtors[i].v === 0) i++;
    if (creditors[j].v === 0) j++;
  }
  return out;
}

/**
 * Reemplaza en los calendarios estimados los días que ya tienen precio real
 * (por ejemplo, confirmados con una búsqueda en vivo).
 */
export function overrideCalendars(base: CalendarResult[], real: CalendarResult[]): CalendarResult[] {
  // 1) Calibrar: si los estimados están corridos respecto de los precios reales ya confirmados,
  //    se ajustan por la mediana de la relación real/estimado (por ruta, o global si no hay).
  const median = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
  const ratios = new Map<string, number[]>();
  for (const r of real) {
    const b = base.find((c) => c.from === r.from && c.to === r.to && c.provider === 'demo');
    for (const d of r.days) {
      const est = b?.days.find((x) => x.date === d.date)?.price;
      if (d.price && est) ratios.set(`${r.from}-${r.to}`, [...(ratios.get(`${r.from}-${r.to}`) ?? []), d.price / est]);
    }
  }
  const global = median([...ratios.values()].flat());
  const out = base.map((c) => {
    const f = c.provider === 'demo' ? median(ratios.get(`${c.from}-${c.to}`) ?? []) ?? global : null;
    return { ...c, days: c.days.map((d) => (f && d.price != null ? { ...d, price: Math.round(d.price * f) } : d)) };
  });
  // 2) Reemplazar los días confirmados por su precio real.
  for (const r of real) {
    let target = out.find((c) => c.from === r.from && c.to === r.to);
    if (!target) {
      target = { ...r, days: [] };
      out.push(target);
    }
    for (const d of r.days) {
      const i = target.days.findIndex((x) => x.date === d.date);
      if (i >= 0) target.days[i] = d;
      else target.days.push(d);
    }
  }
  return out;
}
