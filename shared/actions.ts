// Acciones sobre un viaje. El servidor las aplica de a una (atómicamente) para que varias
// personas puedan editar el mismo viaje a la vez sin pisarse los cambios.
import type { Activity, ChecklistItem, Expense, FlightOption, Lodging, PackingItem, Participant, Trip } from './types';

export const PALETTE = ['#0ea5e9', '#f97316', '#10b981', '#a855f7', '#ef4444', '#eab308', '#14b8a6', '#ec4899', '#6366f1', '#84cc16', '#f43f5e', '#06b6d4'];

export type TripAction =
  | { type: 'updateTrip'; patch: Partial<Pick<Trip, 'name' | 'emoji' | 'purpose' | 'destinationProvince' | 'destinations' | 'windowStart' | 'windowEnd' | 'nights' | 'flexibleNights' | 'arrivalTarget'>> }
  | { type: 'addParticipant'; participant: Pick<Participant, 'id' | 'name' | 'origin'> & Partial<Participant> }
  | { type: 'updateParticipant'; id: string; patch: Partial<Omit<Participant, 'id'>> }
  | { type: 'removeParticipant'; id: string }
  | { type: 'chooseFlight'; participantId: string; direction: 'ida' | 'vuelta'; flight: FlightOption | null }
  | { type: 'toggleVote'; key: string; participantId: string }
  | { type: 'addExpense'; expense: Expense }
  | { type: 'removeExpense'; id: string }
  | { type: 'addChecklist'; item: ChecklistItem }
  | { type: 'toggleChecklist'; id: string }
  | { type: 'removeChecklist'; id: string }
  | { type: 'setLodging'; lodging: Lodging | null }
  | { type: 'addActivity'; activity: Activity }
  | { type: 'removeActivity'; id: string }
  | { type: 'toggleAttend'; id: string; participantId: string }
  | { type: 'addPacking'; items: PackingItem[] }
  | { type: 'togglePacked'; id: string; participantId: string }
  | { type: 'removePacking'; id: string };

/** Completa campos que los viajes creados con versiones anteriores no tenían. */
export function normalizeTrip(t: Trip): Trip {
  return { ...t, activities: t.activities ?? [], packing: t.packing ?? [], checklist: t.checklist ?? [], expenses: t.expenses ?? [], votes: t.votes ?? [] };
}

export function applyAction(trip: Trip, a: TripAction): Trip {
  const t: Trip = normalizeTrip(structuredClone(trip));
  switch (a.type) {
    case 'updateTrip':
      Object.assign(t, a.patch);
      break;
    case 'addParticipant': {
      if (t.participants.some((p) => p.id === a.participant.id)) break;
      const used = new Set(t.participants.map((p) => p.color));
      t.participants.push({
        unavailable: [],
        status: 'buscando',
        color: PALETTE.find((c) => !used.has(c)) ?? PALETTE[t.participants.length % PALETTE.length],
        joinedAt: new Date().toISOString(),
        ...a.participant,
      });
      break;
    }
    case 'updateParticipant': {
      const p = t.participants.find((x) => x.id === a.id);
      if (p) Object.assign(p, a.patch);
      break;
    }
    case 'removeParticipant':
      t.participants = t.participants.filter((p) => p.id !== a.id);
      t.votes = t.votes.map((v) => ({ ...v, voters: v.voters.filter((x) => x !== a.id) }));
      t.expenses = t.expenses.filter((e) => e.paidBy !== a.id).map((e) => ({ ...e, splitAmong: e.splitAmong.filter((x) => x !== a.id) }));
      break;
    case 'chooseFlight': {
      const p = t.participants.find((x) => x.id === a.participantId);
      if (!p) break;
      p.chosen = { ...(p.chosen ?? {}), [a.direction]: a.flight ?? undefined };
      if (p.status !== 'comprado') p.status = p.chosen.ida || p.chosen.vuelta ? 'elegido' : 'buscando';
      break;
    }
    case 'toggleVote': {
      let v = t.votes.find((x) => x.key === a.key);
      if (!v) {
        v = { key: a.key, voters: [] };
        t.votes.push(v);
      }
      v.voters = v.voters.includes(a.participantId) ? v.voters.filter((x) => x !== a.participantId) : [...v.voters, a.participantId];
      t.votes = t.votes.filter((x) => x.voters.length > 0);
      break;
    }
    case 'addExpense':
      t.expenses.push(a.expense);
      break;
    case 'removeExpense':
      t.expenses = t.expenses.filter((e) => e.id !== a.id);
      break;
    case 'addChecklist':
      t.checklist.push(a.item);
      break;
    case 'toggleChecklist': {
      const c = t.checklist.find((x) => x.id === a.id);
      if (c) c.done = !c.done;
      break;
    }
    case 'removeChecklist':
      t.checklist = t.checklist.filter((c) => c.id !== a.id);
      break;
    case 'setLodging':
      t.lodging = a.lodging ?? undefined;
      break;
    case 'addActivity':
      t.activities.push(a.activity);
      t.activities.sort((x, y) => `${x.date}${x.time ?? '99'}`.localeCompare(`${y.date}${y.time ?? '99'}`));
      break;
    case 'removeActivity':
      t.activities = t.activities.filter((x) => x.id !== a.id);
      break;
    case 'toggleAttend': {
      const x = t.activities.find((y) => y.id === a.id);
      if (x) x.attendees = x.attendees.includes(a.participantId) ? x.attendees.filter((p) => p !== a.participantId) : [...x.attendees, a.participantId];
      break;
    }
    case 'addPacking': {
      const have = new Set(t.packing.map((p) => p.text.toLowerCase()));
      for (const it of a.items) {
        const k = it.text.toLowerCase();
        if (have.has(k)) continue;
        have.add(k);
        t.packing.push(it);
      }
      break;
    }
    case 'togglePacked': {
      const x = t.packing.find((y) => y.id === a.id);
      if (x) x.doneBy = x.doneBy.includes(a.participantId) ? x.doneBy.filter((p) => p !== a.participantId) : [...x.doneBy, a.participantId];
      break;
    }
    case 'removePacking':
      t.packing = t.packing.filter((x) => x.id !== a.id);
      break;
  }
  t.updatedAt = new Date().toISOString();
  return t;
}

export function defaultChecklist(purpose: Trip['purpose']): ChecklistItem[] {
  const common = ['Definir fechas entre todos', 'Sacar pasajes de ida y vuelta', 'Reservar alojamiento', 'Hacer check-in online (48 h antes)', 'Revisar equipaje permitido por la tarifa'];
  const extra = purpose === 'trabajo'
    ? ['Confirmar agenda / reuniones', 'Pedir viáticos o reintegro', 'Guardar facturas para rendición']
    : ['Armar itinerario de actividades', 'Reservar excursiones', 'Definir quién lleva qué'];
  return [...common, ...extra].map((text, i) => ({ id: `c${i}`, text, done: false }));
}
