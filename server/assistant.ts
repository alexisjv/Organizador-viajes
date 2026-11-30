// Asistente de viajes con IA (Claude). Flujo:
// 1) Claude interpreta lo que la persona escribió o dictó y lo convierte en un pedido estructurado.
// 2) El planificador arma las mejores ventanas de fechas con feriados y fines de semana.
// 3) Se estiman precios para todas y se confirman con búsquedas reales las 3 mejores.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { AIRPORTS, airportByIata } from '../shared/airports';
import { addDays, daysBetween } from '../shared/matching';
import { planWindows, type PlanLeg, type PlanOption, type PlanResult, type TripIntent } from '../shared/planner';
import { holidays } from './holidays';
import { calendar, search } from './providers';

const MODEL = 'claude-opus-5-5';

const IntentSchema = z.object({
  origins: z.array(z.string()).describe('Códigos IATA de los aeropuertos de salida de cada persona.'),
  destinations: z.array(z.string()).describe('Códigos IATA del destino pedido. Vacío si la persona no sabe a dónde ir.'),
  destinationIdeas: z.array(z.string()).describe('Si el destino está abierto, hasta 3 IATA sugeridos que encajen con lo que pidió. Vacío si eligió destino.'),
  windowStart: z.string().describe('Primer día posible de viaje, YYYY-MM-DD.'),
  windowEnd: z.string().describe('Último día posible de regreso, YYYY-MM-DD.'),
  daysOff: z.number().int().nullable().describe('Días hábiles que puede tomarse (vacaciones, días libres). null si no lo dijo.'),
  tripDays: z.number().int().nullable().describe('Duración fija del viaje en días (ida y vuelta incluidas) si la pidió. null si es flexible.'),
  travelers: z.number().int().describe('Cantidad de personas que viajan.'),
  budget: z.number().nullable().describe('Tope por persona para ida y vuelta en pesos argentinos, o null.'),
  purpose: z.enum(['trabajo', 'ocio']),
  summary: z.string().describe('Una oración en español rioplatense que resume lo que entendiste, empezando con "Entendí".'),
  missing: z.array(z.string()).describe('Preguntas cortas si falta algo indispensable (por ejemplo, desde qué ciudad sale). Vacío si se puede buscar.'),
});

const AIRPORT_LIST = AIRPORTS.map((a) => `${a.iata}: ${a.city} (${a.province})`).join('\n');

const SYSTEM = `Sos el asistente de viajes de "Rumbo Común", una app para organizar viajes por Argentina en avión.
Tu tarea es entender lo que la persona cuenta y devolver un pedido de búsqueda estructurado. No inventes vuelos ni precios: de eso se encarga la app.

Aeropuertos disponibles (sólo podés usar estos códigos):
${AIRPORT_LIST}

Criterios:
- Ciudad de Buenos Aires o "Capital" → AEP. Si dice Ezeiza, EZE. Una provincia sin ciudad → su aeropuerto principal.
- Si no dice desde dónde sale, dejá origins vacío y preguntalo en missing.
- Si no sabe a dónde ir, dejá destinations vacío y sugerí hasta 3 destinos en destinationIdeas que encajen con lo que contó (playa, montaña, nieve, vino, naturaleza, ciudad, clima, distancia). No sugieras su propia ciudad.
- "Tengo N días libres/off/de vacaciones" → daysOff = N (días hábiles a pedir; la app suma fines de semana y feriados).
- "Un finde largo" → tripDays 3 o 4 y daysOff 1. "Una semana" → tripDays 7.
- Fechas: si nombra un mes, la ventana es ese mes (si ya pasó este año, el del año que viene). Si no dice cuándo, usá desde dentro de 7 días hasta 60 días después. La ventana nunca puede empezar antes de mañana ni durar más de 120 días.
- travelers: 1 si no dice otra cosa. purpose: "trabajo" si menciona trabajo, empresa o reunión con colegas como motivo del viaje; si son días libres del trabajo para pasear, es "ocio".
- summary: cálido y breve, en español rioplatense (vos), sin emojis.`;

const client = () => new Anthropic(); // toma ANTHROPIC_API_KEY del entorno

export const assistantEnabled = () => !!process.env.ANTHROPIC_API_KEY?.trim();

/** Paso 1: Claude interpreta el pedido. */
export async function understand(text: string, today: string): Promise<TripIntent> {
  const response = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    // Si el modelo declinara el pedido, otro modelo responde en la misma llamada.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: betaZodOutputFormat(IntentSchema) },
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: `Hoy es ${today}.\n\nLo que cuenta la persona:\n"""${text}"""` }],
  });
  if (response.stop_reason === 'refusal' || !response.parsed_output) {
    throw new Error('La IA no pudo interpretar el pedido. Probá contarlo con otras palabras.');
  }
  return sanitize(response.parsed_output, today);
}

/** Validación: sólo aeropuertos que existen, fechas futuras y rangos razonables. */
export function sanitize(raw: z.infer<typeof IntentSchema>, today: string): TripIntent {
  const iata = (xs: string[]) => Array.from(new Set(xs.map((x) => x.trim().toUpperCase()).filter((x) => airportByIata(x))));
  const tomorrow = addDays(today, 1);
  let start = /^\d{4}-\d{2}-\d{2}$/.test(raw.windowStart) && raw.windowStart >= tomorrow ? raw.windowStart : addDays(today, 7);
  let end = /^\d{4}-\d{2}-\d{2}$/.test(raw.windowEnd) && raw.windowEnd > start ? raw.windowEnd : addDays(start, 53);
  if (daysBetween(start, end) > 120) end = addDays(start, 120);
  if (end <= start) end = addDays(start, 30);
  const origins = iata(raw.origins).slice(0, 4);
  const destinations = iata(raw.destinations).filter((d) => !origins.includes(d)).slice(0, 3);
  const ideas = iata(raw.destinationIdeas).filter((d) => !origins.includes(d)).slice(0, 3);
  return {
    origins,
    destinations,
    destinationIdeas: destinations.length ? [] : ideas,
    windowStart: start,
    windowEnd: end,
    daysOff: raw.daysOff != null && raw.daysOff >= 0 ? Math.min(raw.daysOff, 30) : null,
    tripDays: raw.tripDays != null && raw.tripDays >= 2 ? Math.min(raw.tripDays, 30) : null,
    travelers: Math.max(1, Math.min(raw.travelers || 1, 20)),
    budget: raw.budget && raw.budget > 0 ? raw.budget : null,
    purpose: raw.purpose === 'trabajo' ? 'trabajo' : 'ocio',
    summary: raw.summary.slice(0, 400),
    missing: origins.length ? raw.missing.slice(0, 3) : raw.missing.length ? raw.missing.slice(0, 3) : ['¿Desde qué ciudad salís?'],
  };
}

/** Pasos 2 y 3: ventanas de fechas + precios. */
export async function plan(intent: TripIntent): Promise<PlanResult> {
  const years = Array.from(new Set([+intent.windowStart.slice(0, 4), +intent.windowEnd.slice(0, 4)]));
  const hol = new Set((await Promise.all(years.map(holidays))).flat().map((h) => h.date));
  const windows = planWindows(intent, hol, 8);
  const dests = (intent.destinations.length ? intent.destinations : intent.destinationIdeas).slice(0, 3);
  if (!windows.length || !dests.length || !intent.origins.length) return { intent, options: [], searches: 0 };

  // Estimación: precio mínimo por día de cada ruta (gratis con Travelpayouts o estimado).
  const cals = new Map<string, Map<string, number>>();
  await Promise.all(
    dests.flatMap((d) =>
      intent.origins.flatMap((o) =>
        [[o, d], [d, o]].map(async ([f, t]) => {
          const c = await calendar(f, t, intent.windowStart, intent.windowEnd).catch(() => null);
          cals.set(`${f}-${t}`, new Map((c?.days ?? []).filter((x) => x.price != null).map((x) => [x.date, x.price!])));
        }),
      ),
    ),
  );
  const est = (f: string, t: string, d: string) => cals.get(`${f}-${t}`)?.get(d) ?? null;

  const candidates = dests.flatMap((destination) =>
    windows.map((w) => {
      const legs = intent.origins.map((o) => {
        const a = est(o, destination, w.start);
        const b = est(destination, o, w.end);
        return a != null && b != null ? a + b : null;
      });
      const known = legs.filter((x): x is number => x != null);
      const total = known.length === legs.length ? known.reduce((s, x) => s + x, 0) : null;
      return { destination, w, total };
    }),
  );
  // Orden: más días de viaje primero; a igualdad, más barato.
  candidates.sort((a, b) => b.w.days - a.w.days || (a.total ?? Infinity) - (b.total ?? Infinity));

  // Elegimos hasta 3 opciones variadas (no todas del mismo destino si hay varios).
  const chosen: typeof candidates = [];
  for (const c of candidates) {
    if (chosen.length >= 3) break;
    if (dests.length > 1 && chosen.filter((x) => x.destination === c.destination).length >= 2) continue;
    if (chosen.some((x) => x.destination === c.destination && x.w.start === c.w.start)) continue;
    chosen.push(c);
  }

  // Confirmación con búsquedas reales (las mismas que después usa la app, quedan en caché).
  let searches = 0;
  const options: PlanOption[] = await Promise.all(
    chosen.map(async (c) => {
      const legs: PlanLeg[] = await Promise.all(
        intent.origins.map(async (o) => {
          const [ri, rv] = await Promise.all([search(o, [c.destination], c.w.start), search(c.destination, [o], c.w.end)]);
          searches += 2;
          const ida = ri.options[0] ?? null;
          const vuelta = rv.options[0] ?? null;
          return { origin: o, ida, vuelta, total: ida && vuelta ? ida.price + vuelta.price : null };
        }),
      );
      const known = legs.map((l) => l.total).filter((x): x is number => x != null);
      const total = known.length === legs.length ? known.reduce((s, x) => s + x, 0) : null;
      const real = legs.every((l) => (l.ida?.provider ?? 'demo') !== 'demo' && (l.vuelta?.provider ?? 'demo') !== 'demo');
      return { window: c.w, destination: c.destination, legs, total, perPerson: total != null ? Math.round(total / legs.length) : null, real };
    }),
  );
  options.sort((a, b) => b.window.days - a.window.days || (a.total ?? Infinity) - (b.total ?? Infinity));
  return { intent, options, searches };
}

// Límite simple por IP para cuidar el costo de la IA y la cuota de búsquedas.
const hits = new Map<string, number[]>();
export function allow(ip: string, perHour = 15) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 3600_000);
  if (list.length >= perHour) return false;
  list.push(now);
  hits.set(ip, list);
  return true;
}
