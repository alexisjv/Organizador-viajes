import 'dotenv/config';
import { secretFilesLoaded } from './secrets'; // antes que store.ts: puede completar variables
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { customAlphabet } from 'nanoid';
import { airportByIata } from '../shared/airports';
import { defaultChecklist, normalizeTrip, type TripAction } from '../shared/actions';
import type { Trip } from '../shared/types';
import { holidays } from './holidays';
import { weather } from './weather';
import { allow, assistantEnabled, plan, understand } from './assistant';
import { bookingOptions, calendar, providerStatus, search } from './providers';
import { createTrip, deleteTrip, dispatch, getTrip, storageHealth, storeKind } from './store';

const app = express();
app.set('trust proxy', 1); // Render pone un proxy adelante: así req.ip es la IP real
app.use(express.json({ limit: '1mb' }));

const newId = customAlphabet('23456789abcdefghjkmnpqrstuvwxyz', 10);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const bad = (res: Response, msg: string) => res.status(400).json({ error: msg });
const iataList = (v: unknown) =>
  String(v ?? '')
    .toUpperCase()
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[A-Z]{3}$/.test(s) && airportByIata(s));

// ── Fuentes de datos ─────────────────────────────────────────────────────────
app.get('/api/providers', (_req, res) => res.json({ ...providerStatus(), assistant: assistantEnabled() }));

// Diagnóstico: dónde se guardan los viajes y si la base responde (no expone claves).
app.get('/api/health', async (_req, res) => res.json({ storage: await storageHealth(), secretFiles: secretFilesLoaded }));

app.get('/api/holidays', async (req, res) => {
  const years = String(req.query.years ?? new Date().getFullYear())
    .split(',')
    .map(Number)
    .filter((y) => y > 2000 && y < 2100)
    .slice(0, 3);
  res.json((await Promise.all(years.map(holidays))).flat());
});

app.get('/api/search', async (req, res) => {
  const [from] = iataList(req.query.from);
  const to = iataList(req.query.to);
  const date = String(req.query.date ?? '');
  const adults = Math.min(9, Math.max(1, Number(req.query.adults ?? 1) || 1));
  if (!from || !to.length || !DATE.test(date)) return bad(res, 'Parámetros inválidos: from, to (IATA) y date (YYYY-MM-DD)');
  res.json(await search(from, to, date, adults));
});

app.get('/api/calendar', async (req, res) => {
  const [from] = iataList(req.query.from);
  const [to] = iataList(req.query.to);
  const start = String(req.query.start ?? '');
  const end = String(req.query.end ?? '');
  if (!from || !to || !DATE.test(start) || !DATE.test(end) || end < start) return bad(res, 'Parámetros inválidos');
  res.json(await calendar(from, to, start, end, req.query.deep === '1'));
});

app.get('/api/weather', async (req, res) => {
  const [iata] = iataList(req.query.iata);
  const start = String(req.query.start ?? '');
  const end = String(req.query.end ?? '');
  if (!iata || !DATE.test(start) || !DATE.test(end) || end < start) return bad(res, 'Parámetros inválidos');
  res.json(await weather(iata, start, end));
});

// Asistente con IA: interpreta el pedido en lenguaje natural y propone fechas y vuelos.
app.post('/api/assistant', async (req, res) => {
  if (!assistantEnabled()) return res.status(503).json({ error: 'El asistente con IA todavía no está activado en este servidor.' });
  const text = String(req.body?.text ?? '').trim().slice(0, 2000);
  if (text.length < 8) return bad(res, 'Contame un poco más: desde dónde salís, cuándo te gustaría viajar o cuántos días tenés.');
  if (!allow(req.ip ?? 'x')) return res.status(429).json({ error: 'Hiciste muchas consultas seguidas. Probá de nuevo en un rato.' });
  const today = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10); // hora de Argentina
  const intent = await understand(text, today);
  if (!intent.origins.length) return res.json({ intent, options: [], searches: 0 });
  res.json(await plan(intent));
});

app.post('/api/booking-options', async (req, res) => {
  const { token, from, to, date } = req.body ?? {};
  if (typeof token !== 'string' || !DATE.test(date)) return bad(res, 'Falta booking token');
  res.json(await bookingOptions(token, from, to, date));
});

// ── Viajes compartidos ───────────────────────────────────────────────────────
const listeners = new Map<string, Set<Response>>();
const broadcast = (trip: Trip) => {
  for (const r of listeners.get(trip.id) ?? []) r.write(`data: ${JSON.stringify(trip)}\n\n`);
};

app.post('/api/trips', async (req, res) => {
  const b = req.body ?? {};
  const destinations = iataList((b.destinations ?? []).join(','));
  if (!b.name || !destinations.length || !DATE.test(b.windowStart) || !DATE.test(b.windowEnd)) {
    return bad(res, 'Faltan datos del viaje (nombre, destino y fechas)');
  }
  const now = new Date().toISOString();
  const purpose = b.purpose === 'trabajo' ? 'trabajo' : 'ocio';
  const trip: Trip = {
    id: newId(),
    name: String(b.name).slice(0, 80),
    emoji: String(b.emoji ?? '✈️').slice(0, 4),
    purpose,
    destinationProvince: String(b.destinationProvince ?? airportByIata(destinations[0])!.province),
    destinations,
    windowStart: b.windowStart,
    windowEnd: b.windowEnd,
    nights: Math.max(1, Math.min(30, Number(b.nights) || 3)),
    flexibleNights: Math.max(0, Math.min(5, Number(b.flexibleNights) || 0)),
    arrivalTarget: b.arrivalTarget || undefined,
    participants: [],
    votes: [],
    expenses: [],
    checklist: defaultChecklist(purpose),
    activities: [],
    packing: [],
    createdAt: now,
    updatedAt: now,
  };
  res.status(201).json(await createTrip(trip));
});

// Restaurar un viaje desde la copia que guarda el celular de alguien del grupo
// (por si el servidor lo perdió, por ejemplo al reiniciarse en un hosting gratuito).
app.post('/api/trips/:id/restore', async (req, res) => {
  const id = req.params.id;
  const existing = await getTrip(id);
  if (existing) return res.json(existing);
  const t = req.body as Trip;
  const valid =
    t && t.id === id && /^[a-z0-9]{6,20}$/i.test(id) && typeof t.name === 'string' &&
    Array.isArray(t.participants) && Array.isArray(t.destinations) && iataList(t.destinations.join(',')).length > 0 &&
    DATE.test(t.windowStart) && DATE.test(t.windowEnd);
  if (!valid) return bad(res, 'Copia del viaje inválida');
  res.status(201).json(await createTrip(normalizeTrip(t)));
});

app.get('/api/trips/:id', async (req, res) => {
  const t = await getTrip(req.params.id);
  return t ? res.json(t) : res.status(404).json({ error: 'Viaje no encontrado' });
});

app.post('/api/trips/:id/actions', async (req, res) => {
  const action = req.body as TripAction;
  if (!action?.type) return bad(res, 'Acción inválida');
  const t = await dispatch(req.params.id, action);
  if (!t) return res.status(404).json({ error: 'Viaje no encontrado' });
  broadcast(t);
  res.json(t);
});

app.delete('/api/trips/:id', async (req, res) => {
  await deleteTrip(req.params.id);
  res.status(204).end();
});

// Actualizaciones en vivo (Server-Sent Events): todos ven los cambios de los demás al instante.
app.get('/api/trips/:id/events', async (req, res) => {
  const id = req.params.id;
  if (!(await getTrip(id))) return res.status(404).end();
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  const set = listeners.get(id) ?? new Set();
  set.add(res);
  listeners.set(id, set);
  const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
  req.on('close', () => {
    clearInterval(ping);
    set.delete(res);
  });
});

// ── Frontend compilado (producción) ──────────────────────────────────────────
const dist = path.resolve('dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(502).json({ error: err.message || 'Error inesperado' });
});

const port = Number(process.env.PORT ?? 8787);
app.listen(port, () => {
  const s = providerStatus();
  console.log(`✈️  Rumbo Común API en http://localhost:${port}`);
  console.log(`   Viajes guardados en: ${storeKind}`);
  console.log(`   Fuente activa: ${s.active}${s.active === 'demo' ? ' (configurá claves en .env para datos reales)' : ''}`);
});
