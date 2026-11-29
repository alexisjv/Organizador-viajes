import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBestCombos, settle, dateRange, addDays, isLocal } from '../shared/matching';
import { applyAction } from '../shared/actions';
import { syncPick } from '../shared/sync';
import { aerolineasUrl, aviasalesUrl, flybondiUrl, googleFlightsUrl, skyscannerUrl, despegarUrl } from '../shared/links';
import { isoDurationToMin } from '../server/providers/duffel';
import { demoSearch } from '../server/providers/demo';
import type { CalendarResult, FlightOption, Trip } from '../shared/types';

const baseTrip = (): Trip => ({
  id: 't1', name: 'Test', emoji: '✈️', purpose: 'trabajo', destinationProvince: 'Salta', destinations: ['SLA'],
  windowStart: '2027-03-01', windowEnd: '2027-03-10', nights: 3, flexibleNights: 0,
  participants: [], votes: [], expenses: [], checklist: [], activities: [], packing: [], createdAt: '', updatedAt: '',
});

const cal = (from: string, to: string, prices: Record<string, number>): CalendarResult => ({
  provider: 'demo', from, to, days: Object.entries(prices).map(([date, price]) => ({ date, price })),
});

test('dateRange y addDays', () => {
  assert.deepEqual(dateRange('2027-02-27', '2027-03-02'), ['2027-02-27', '2027-02-28', '2027-03-01', '2027-03-02']);
  assert.equal(addDays('2027-12-31', 1), '2028-01-01');
});

test('findBestCombos elige la combinación más barata para el grupo', () => {
  let t = baseTrip();
  t = applyAction(t, { type: 'addParticipant', participant: { id: 'a', name: 'Ana', origin: 'COR' } });
  t = applyAction(t, { type: 'addParticipant', participant: { id: 'b', name: 'Beto', origin: 'MDZ' } });
  const all = (v: number) => Object.fromEntries(dateRange(t.windowStart, t.windowEnd).map((d) => [d, v]));
  const cals = [
    cal('COR', 'SLA', { ...all(100), '2027-03-04': 40 }),
    cal('SLA', 'COR', all(100)),
    cal('MDZ', 'SLA', { ...all(100), '2027-03-04': 50 }),
    cal('SLA', 'MDZ', { ...all(100), '2027-03-07': 30 }),
  ];
  const best = findBestCombos(t, cals)[0];
  assert.equal(best.arrive, '2027-03-04');
  assert.equal(best.depart, '2027-03-07');
  assert.equal(best.groupTotal, 40 + 100 + 50 + 30);
});

test('findBestCombos respeta días no disponibles y presupuesto', () => {
  let t = baseTrip();
  t = applyAction(t, { type: 'addParticipant', participant: { id: 'a', name: 'Ana', origin: 'COR', budget: 150 } });
  t = applyAction(t, { type: 'updateParticipant', id: 'a', patch: { unavailable: ['2027-03-05'] } });
  const all = (v: number) => Object.fromEntries(dateRange(t.windowStart, t.windowEnd).map((d) => [d, v]));
  const combos = findBestCombos(t, [cal('COR', 'SLA', all(100)), cal('SLA', 'COR', all(100))], { limit: 1000 });
  assert.ok(combos.every((c) => !(c.arrive <= '2027-03-05' && c.depart >= '2027-03-05')));
  assert.ok(combos.every((c) => c.overBudget === 1));
});

test('isLocal trata AEP y EZE como Buenos Aires', () => {
  const t = { ...baseTrip(), destinations: ['EZE'] };
  assert.equal(isLocal({ origin: 'AEP' } as never, t), true);
  assert.equal(isLocal({ origin: 'COR' } as never, t), false);
});

test('settle calcula transferencias mínimas', () => {
  let t = baseTrip();
  for (const [id, name] of [['a', 'A'], ['b', 'B'], ['c', 'C']]) t = applyAction(t, { type: 'addParticipant', participant: { id, name, origin: 'COR' } });
  t = applyAction(t, { type: 'addExpense', expense: { id: 'e1', description: 'Cabaña', amount: 300, paidBy: 'a', splitAmong: [] } });
  const tr = settle(t);
  assert.deepEqual(tr.map((x) => [x.from, x.to, x.amount]).sort(), [['b', 'a', 100], ['c', 'a', 100]]);
});

test('acciones: votar, elegir vuelo y sacar participante', () => {
  let t = baseTrip();
  t = applyAction(t, { type: 'addParticipant', participant: { id: 'a', name: 'A', origin: 'COR' } });
  t = applyAction(t, { type: 'toggleVote', key: 'k', participantId: 'a' });
  assert.deepEqual(t.votes, [{ key: 'k', voters: ['a'] }]);
  t = applyAction(t, { type: 'toggleVote', key: 'k', participantId: 'a' });
  assert.deepEqual(t.votes, []);
  const f = demoSearch('COR', 'SLA', '2027-03-04').options[0];
  t = applyAction(t, { type: 'chooseFlight', participantId: 'a', direction: 'ida', flight: f });
  assert.equal(t.participants[0].status, 'elegido');
  t = applyAction(t, { type: 'removeParticipant', id: 'a' });
  assert.equal(t.participants.length, 0);
});

test('syncPick prefiere llegadas cercanas cuando se le da peso', () => {
  const mk = (id: string, arr: string, price: number): FlightOption => ({
    id, provider: 'demo', from: 'X', to: 'Y', date: '2027-03-04', price, currency: 'ARS', airlines: ['A'],
    departure: '2027-03-04T06:00', arrival: `2027-03-04T${arr}`, durationMin: 60, stops: 0, segments: [], fetchedAt: '',
  });
  const lists = [[mk('a1', '08:00', 100), mk('a2', '18:00', 90)], [mk('b1', '08:30', 100)]];
  assert.equal(syncPick(lists, 'arrival', 0).picks[0]?.id, 'a2');
  assert.equal(syncPick(lists, 'arrival', 50).picks[0]?.id, 'a1');
});

test('links de compra con el formato esperado', () => {
  const q = { from: 'COR', to: 'BRC', date: '2027-01-10', returnDate: '2027-01-15' };
  assert.match(googleFlightsUrl(q), /^https:\/\/www\.google\.com\/travel\/flights\?q=Flights%20to%20BRC%20from%20COR%20on%202027-01-10%20through%202027-01-15/);
  assert.equal(skyscannerUrl(q), 'https://www.skyscanner.com.ar/transporte/vuelos/cor/brc/270110/270115/?adultsv2=1&cabinclass=economy&rtn=1');
  assert.equal(aviasalesUrl(q), 'https://www.aviasales.com/search/COR1001BRC15011');
  assert.match(aerolineasUrl(q), /leg=COR-BRC-20270110&leg=BRC-COR-20270115/);
  assert.match(flybondiUrl(q), /fromCityCode=COR&toCityCode=BRC&returnDate=2027-01-15|returnDate=2027-01-15/);
  assert.equal(despegarUrl({ ...q, returnDate: undefined }), 'https://www.despegar.com.ar/shop/flights/results/oneway/COR/BRC/2027-01-10/1/0/0');
});

test('duración ISO de Duffel', () => {
  assert.equal(isoDurationToMin('PT2H15M'), 135);
  assert.equal(isoDurationToMin('P1DT1H'), 1500);
});

test('demo genera vuelos coherentes (llegada después de salida, escala vía AEP)', () => {
  const r = demoSearch('MDZ', 'USH', '2027-02-02');
  assert.ok(r.options.length > 0);
  for (const f of r.options) {
    assert.ok(f.arrival > f.departure);
    assert.ok(f.estimated);
    if (f.stops) assert.equal(f.segments[0].to, 'AEP');
  }
});

test('overrideCalendars calibra estimados y respeta precios reales', async () => {
  const { overrideCalendars } = await import('../shared/matching');
  const base = [cal('COR', 'SLA', { '2027-03-01': 100, '2027-03-02': 100 })];
  const real: CalendarResult[] = [{ provider: 'serpapi', from: 'COR', to: 'SLA', days: [{ date: '2027-03-01', price: 300 }] }];
  const out = overrideCalendars(base, real)[0].days;
  assert.equal(out.find((d) => d.date === '2027-03-01')!.price, 300);
  assert.equal(out.find((d) => d.date === '2027-03-02')!.price, 300); // estimado x3
});

test('el calendario .ics trae alarmas de check-in y la agenda', async () => {
  const { buildIcs } = await import('../src/lib/exporters');
  let t = baseTrip();
  t = applyAction(t, { type: 'addParticipant', participant: { id: 'a', name: 'Ana', origin: 'COR' } });
  const f = demoSearch('COR', 'SLA', '2027-03-04').options[0];
  t = applyAction(t, { type: 'chooseFlight', participantId: 'a', direction: 'ida', flight: f });
  t = applyAction(t, { type: 'addActivity', activity: { id: 'x', date: '2027-03-05', time: '10:00', title: 'Reunión, sala 1', attendees: ['a'] } });
  const ics = buildIcs(t, t.participants);
  assert.match(ics, /TRIGGER:-PT48H/);
  assert.match(ics, /TRIGGER:-PT3H/);
  assert.match(ics, /SUMMARY:Reunión\\, sala 1/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length, f.segments.length + 1);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
});
