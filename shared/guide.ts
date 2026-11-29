// Asistente: qué etapas del viaje están hechas y cuál es el próximo paso para cada persona.
import { isLocal } from './matching';
import { checkinState } from './travel';
import type { Trip } from './types';

export type GuideTab = 'inicio' | 'grupo' | 'fechas' | 'pasajes' | 'viaje' | 'mas';

export interface GuideStep {
  id: 'grupo' | 'fechas' | 'pasajes' | 'alojamiento' | 'checkin' | 'valija';
  label: string;
  done: boolean;
  tab: GuideTab;
  section?: string;
}

export interface NextAction {
  key: string;
  emoji: string;
  title: string;
  text: string;
  cta: string;
  tab: GuideTab;
  section?: string;
  action?: 'invite' | 'join';
}

export function guide(trip: Trip, meId: string | null | undefined, now: string, hasDates: boolean): { steps: GuideStep[]; next: NextAction; progress: number } {
  const me = trip.participants.find((p) => p.id === meId);
  const travelers = trip.participants.filter((p) => !isLocal(p, trip));
  const allBought = travelers.length > 0 && travelers.every((p) => p.status === 'comprado');
  const meTraveler = me && !isLocal(me, trip);
  const iVoted = !!me && trip.votes.some((v) => v.voters.includes(me.id));
  const myFlights = me ? ([me.chosen?.ida, me.chosen?.vuelta].filter(Boolean) as NonNullable<typeof me.chosen>['ida'][]) : [];
  const openCheckin = myFlights.find((f) => f && checkinState(f, now).state === 'abierto');
  const myPacked = me ? trip.packing.filter((i) => i.doneBy.includes(me.id)).length : 0;
  const packingDone = trip.packing.length > 0 && myPacked === trip.packing.length;
  const firstFlight = myFlights.map((f) => f!.departure).sort()[0];
  const daysToGo = firstFlight ? (Date.parse(firstFlight + ':00Z') - Date.parse(now + ':00Z')) / 86_400_000 : Infinity;

  const steps: GuideStep[] = [
    { id: 'grupo', label: 'Sumar al grupo', done: trip.participants.length >= 2, tab: 'grupo' },
    { id: 'fechas', label: 'Elegir la fecha', done: trip.votes.length > 0 || allBought, tab: 'fechas' },
    { id: 'pasajes', label: 'Sacar pasajes', done: allBought, tab: 'pasajes' },
    { id: 'alojamiento', label: 'Alojamiento', done: !!trip.lodging, tab: 'viaje', section: 'alojamiento' },
    { id: 'checkin', label: 'Check-in', done: myFlights.length > 0 && myFlights.every((f) => checkinState(f!, now).state === 'cerrado'), tab: 'viaje', section: 'checkin' },
    { id: 'valija', label: 'Armar la valija', done: packingDone, tab: 'viaje', section: 'valija' },
  ];
  const progress = Math.round((steps.filter((s) => s.done).length / steps.length) * 100);

  const next = ((): NextAction => {
    if (!me) return { key: 'join', emoji: '👋', title: 'Sumate al viaje', text: 'Decinos quién sos y desde dónde salís para calcular tus vuelos.', cta: 'Sumarme', tab: 'inicio', action: 'join' };
    if (openCheckin) return { key: 'checkin', emoji: '🎫', title: '¡Ya abrió tu check-in!', text: `Hacelo ahora para el vuelo ${openCheckin.segments[0]?.flightNumber ?? ''} y evitá costos en el aeropuerto.`, cta: 'Hacer el check-in', tab: 'viaje', section: 'checkin' };
    if (trip.participants.length < 2) return { key: 'invite', emoji: '📣', title: 'Invitá al grupo', text: 'Mandá el link por WhatsApp: cada uno pone desde dónde sale.', cta: 'Invitar', tab: 'grupo', action: 'invite' };
    if (!hasDates) return { key: 'dates', emoji: '🗓️', title: 'Revisen las fechas', text: 'Todavía no hay fechas posibles. Ajustá la ventana del viaje.', cta: 'Ver fechas', tab: 'fechas' };
    if (!iVoted && me.status !== 'comprado' && !allBought) return { key: 'vote', emoji: '🗳️', title: 'Votá la fecha', text: 'Mirá las fechas más convenientes para el grupo y decí cuál te sirve.', cta: 'Elegir fecha', tab: 'fechas' };
    if (meTraveler && me.status !== 'comprado') return { key: 'buy', emoji: '✈️', title: 'Sacá tu pasaje', text: 'Ya tenés un vuelo sugerido. Lo comprás en la aerolínea con un toque.', cta: 'Ver mi pasaje', tab: 'pasajes' };
    if (!allBought) {
      const missing = travelers.filter((p) => p.status !== 'comprado').map((p) => p.name.split(' ')[0]);
      return { key: 'wait', emoji: '⏳', title: `Faltan ${missing.length} por sacar pasaje`, text: `${missing.join(', ')}. Mandales un recordatorio por el grupo.`, cta: 'Ver pasajes', tab: 'pasajes' };
    }
    if (!trip.lodging) return { key: 'lodging', emoji: '🏠', title: 'Cargá el alojamiento', text: 'Así todos tienen la dirección y el "Cómo llegar" desde el aeropuerto.', cta: 'Cargar alojamiento', tab: 'viaje', section: 'alojamiento' };
    if (!packingDone && daysToGo <= 10) return { key: 'pack', emoji: '🧳', title: trip.packing.length ? 'Terminá tu valija' : 'Armá tu valija', text: trip.packing.length ? `Llevás ${myPacked} de ${trip.packing.length} cosas.` : 'Te sugerimos qué llevar según el clima del destino.', cta: 'Qué llevar', tab: 'viaje', section: 'valija' };
    if (!trip.activities.length) return { key: 'agenda', emoji: '📅', title: 'Armen la agenda', text: trip.purpose === 'trabajo' ? 'Sumen reuniones y actividades, y cada uno marca a cuáles va.' : 'Sumen excursiones y salidas, y cada uno marca a cuáles va.', cta: 'Ver agenda', tab: 'viaje', section: 'agenda' };
    return { key: 'ready', emoji: '🎉', title: '¡Todo listo!', text: 'Ya está todo organizado. Repasá llegadas y traslados antes de salir.', cta: 'Ver el viaje', tab: 'viaje' };
  })();

  return { steps, next, progress };
}
