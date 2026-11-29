import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, normalizeTrip } from '../shared/actions';
import { checkinInfo, checkinState, countdown, directionsUrl, fmtHM, nowInArgentina, packingSuggestions, transferGroups, weatherLabel } from '../shared/travel';
import type { FlightOption, Trip, WeatherResult } from '../shared/types';

const flight = (id: string, from: string, to: string, dep: string, arr: string, airline = 'JetSMART'): FlightOption => ({
  id, provider: 'serpapi', from, to, date: dep.slice(0, 10), price: 100000, currency: 'ARS', airlines: [airline],
  departure: dep, arrival: arr, durationMin: 120, stops: 0,
  segments: [{ from, to, departure: dep, arrival: arr, airline, flightNumber: 'JA 1' }], fetchedAt: '',
});

function tripWith(people: [string, string, FlightOption?, FlightOption?][]): Trip {
  let t: Trip = {
    id: 't', name: 'T', emoji: '✈️', purpose: 'ocio', destinationProvince: 'Río Negro', destinations: ['BRC'],
    windowStart: '2027-01-10', windowEnd: '2027-01-20', nights: 3, flexibleNights: 0,
    participants: [], votes: [], expenses: [], checklist: [], activities: [], packing: [], createdAt: '', updatedAt: '',
  };
  for (const [id, origin, ida, vuelta] of people) {
    t = applyAction(t, { type: 'addParticipant', participant: { id, name: id, origin } });
    if (ida) t = applyAction(t, { type: 'chooseFlight', participantId: id, direction: 'ida', flight: ida });
    if (vuelta) t = applyAction(t, { type: 'chooseFlight', participantId: id, direction: 'vuelta', flight: vuelta });
  }
  return t;
}

test('transferGroups junta a quienes llegan con menos de 90 min de diferencia', () => {
  const t = tripWith([
    ['ana', 'COR', flight('1', 'COR', 'BRC', '2027-01-15T08:00', '2027-01-15T10:30')],
    ['beto', 'SLA', flight('2', 'SLA', 'BRC', '2027-01-15T09:00', '2027-01-15T11:15')],
    ['caro', 'MDZ', flight('3', 'MDZ', 'BRC', '2027-01-15T15:00', '2027-01-15T17:00')],
  ]);
  const g = transferGroups(t, 'ida');
  assert.equal(g.length, 2);
  assert.deepEqual(g[0].people.map((a) => a.p.id), ['ana', 'beto']);
  assert.equal(g[0].waitMin, 45);
  assert.equal(fmtHM(g[0].meetAt), '11:15');
  assert.deepEqual(g[1].people.map((a) => a.p.id), ['caro']);
});

test('transferGroups en la vuelta propone salir 2 h antes del primer vuelo', () => {
  const t = tripWith([
    ['ana', 'COR', undefined, flight('4', 'BRC', 'COR', '2027-01-18T12:00', '2027-01-18T14:00')],
    ['beto', 'SLA', undefined, flight('5', 'BRC', 'SLA', '2027-01-18T13:00', '2027-01-18T16:00')],
  ]);
  const g = transferGroups(t, 'vuelta');
  assert.equal(g.length, 1);
  assert.equal(fmtHM(g[0].meetAt), '10:00');
});

test('checkinState: falta, abierto y cerrado', () => {
  const f = flight('1', 'COR', 'BRC', '2027-01-15T08:00', '2027-01-15T10:30', 'Aerolíneas Argentinas');
  assert.equal(checkinState(f, '2027-01-12T10:00').state, 'falta');
  assert.equal(checkinState(f, '2027-01-12T10:00').opensAt, '2027-01-13T08:00');
  assert.equal(checkinState(f, '2027-01-14T09:00').state, 'abierto');
  assert.equal(checkinState(f, '2027-01-15T07:30').state, 'cerrado');
  assert.equal(checkinInfo('Aerolíneas Argentinas').url, 'https://www.aerolineas.com.ar/check-in');
});

test('countdown y hora de Argentina', () => {
  assert.deepEqual(countdown('2027-01-15T08:00', '2027-01-13T06:30'), { days: 2, hours: 1, minutes: 30, past: false });
  assert.equal(countdown('2027-01-15T08:00', '2027-01-16T00:00').past, true);
  assert.equal(nowInArgentina(new Date('2027-01-15T12:00:00Z')), '2027-01-15T09:00');
});

test('packingSuggestions usa el clima', () => {
  const t = tripWith([]);
  const frio: WeatherResult = { kind: 'pronostico', source: '', days: [{ date: '2027-01-15', max: 12, min: 2, rainProb: 70, rainMm: 5, code: 61 }] };
  const items = packingSuggestions(t, frio, 3).map(([x]) => x);
  assert.ok(items.some((x) => x.includes('Campera abrigada')));
  assert.ok(items.some((x) => x.includes('Paraguas')));
  assert.ok(items.some((x) => x.includes('DNI')));
  const calor: WeatherResult = { kind: 'pronostico', source: '', days: [{ date: '2027-01-15', max: 33, min: 20, rainProb: 0, rainMm: 0, code: 0 }] };
  const items2 = packingSuggestions({ ...t, destinationProvince: 'Misiones' }, calor, 2).map(([x]) => x);
  assert.ok(items2.some((x) => x.includes('Protector solar')));
  assert.ok(items2.some((x) => x.includes('Repelente')));
  assert.ok(!items2.some((x) => x.includes('Campera abrigada')));
});

test('acciones del modo viaje: alojamiento, agenda y valija', () => {
  let t = tripWith([['ana', 'COR'], ['beto', 'SLA']]);
  t = applyAction(t, { type: 'setLodging', lodging: { name: 'Cabaña', address: 'Av. Bustillo 7500' } });
  assert.equal(t.lodging?.name, 'Cabaña');
  t = applyAction(t, { type: 'addActivity', activity: { id: 'b', date: '2027-01-16', title: 'Cerro', attendees: [] } });
  t = applyAction(t, { type: 'addActivity', activity: { id: 'a', date: '2027-01-15', time: '20:00', title: 'Cena', attendees: [] } });
  assert.deepEqual(t.activities.map((x) => x.id), ['a', 'b']);
  t = applyAction(t, { type: 'toggleAttend', id: 'a', participantId: 'ana' });
  assert.deepEqual(t.activities[0].attendees, ['ana']);
  t = applyAction(t, { type: 'addPacking', items: [{ id: 'p1', text: 'DNI', category: 'documentos', doneBy: [] }, { id: 'p2', text: 'dni', category: 'documentos', doneBy: [] }] });
  assert.equal(t.packing.length, 1, 'no duplica ítems');
  t = applyAction(t, { type: 'togglePacked', id: 'p1', participantId: 'beto' });
  assert.deepEqual(t.packing[0].doneBy, ['beto']);
  t = applyAction(t, { type: 'setLodging', lodging: null });
  assert.equal(t.lodging, undefined);
});

test('normalizeTrip completa viajes viejos sin agenda ni valija', () => {
  const old = { ...tripWith([]) } as Partial<Trip>;
  delete old.activities;
  delete old.packing;
  const n = normalizeTrip(old as Trip);
  assert.deepEqual(n.activities, []);
  assert.deepEqual(n.packing, []);
});

test('clima y cómo llegar', () => {
  assert.equal(weatherLabel(0).emoji, '☀️');
  assert.equal(weatherLabel(63).text, 'Lluvia');
  assert.equal(weatherLabel(null).text, 'Sin datos');
  assert.match(directionsUrl('Av. Bustillo 7500, Bariloche', 'BRC'), /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=Av\.%20Bustillo%207500%2C%20Bariloche&origin=Aeropuerto/);
});

test('guide: el próximo paso cambia según la etapa del viaje', async () => {
  const { guide } = await import('../shared/guide');
  const now = '2027-01-01T10:00';
  let t = tripWith([['ana', 'COR']]);
  assert.equal(guide(t, null, now, true).next.key, 'join');
  assert.equal(guide(t, 'ana', now, true).next.key, 'invite');
  t = tripWith([['ana', 'COR'], ['beto', 'SLA']]);
  assert.equal(guide(t, 'ana', now, true).next.key, 'vote');
  t = applyAction(t, { type: 'toggleVote', key: 'k', participantId: 'ana' });
  assert.equal(guide(t, 'ana', now, true).next.key, 'buy');
  const ida = flight('1', 'COR', 'BRC', '2027-01-15T08:00', '2027-01-15T10:30');
  t = applyAction(t, { type: 'chooseFlight', participantId: 'ana', direction: 'ida', flight: ida });
  t = applyAction(t, { type: 'updateParticipant', id: 'ana', patch: { status: 'comprado' } });
  assert.equal(guide(t, 'ana', now, true).next.key, 'wait');
  t = applyAction(t, { type: 'updateParticipant', id: 'beto', patch: { status: 'comprado' } });
  assert.equal(guide(t, 'ana', now, true).next.key, 'lodging');
  t = applyAction(t, { type: 'setLodging', lodging: { name: 'Cabaña', address: 'X' } });
  assert.equal(guide(t, 'ana', '2027-01-10T10:00', true).next.key, 'pack');
  // 48 h antes del vuelo, el check-in tiene prioridad sobre todo lo demás
  assert.equal(guide(t, 'ana', '2027-01-14T09:00', true).next.key, 'checkin');
  const g = guide(t, 'ana', now, true);
  assert.deepEqual(g.steps.filter((s) => s.done).map((s) => s.id), ['grupo', 'fechas', 'pasajes', 'alojamiento']);
  assert.equal(g.progress, 67);
});
