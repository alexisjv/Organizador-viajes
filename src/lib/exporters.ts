import type { FlightOption, Participant, Trip } from '../../shared/types';
import { airportLabel } from '../../shared/airports';
import { dayLabel, money, time } from './format';

const icsDate = (iso: string) => iso.replace(/[-:]/g, '').slice(0, 13) + '00';

/** Archivo .ics con los vuelos elegidos (para Google Calendar / Outlook / iPhone). */
export function buildIcs(trip: Trip, people: Participant[]) {
  const events: string[] = [];
  for (const p of people) {
    for (const f of [p.chosen?.ida, p.chosen?.vuelta].filter(Boolean) as FlightOption[]) {
      for (const s of f.segments) {
        events.push(
          [
            'BEGIN:VEVENT',
            `UID:${trip.id}-${p.id}-${s.from}-${icsDate(s.departure)}@rumbocomun`,
            `DTSTAMP:${icsDate(new Date().toISOString())}Z`,
            `DTSTART;TZID=America/Argentina/Buenos_Aires:${icsDate(s.departure)}`,
            `DTEND;TZID=America/Argentina/Buenos_Aires:${icsDate(s.arrival)}`,
            `SUMMARY:✈️ ${p.name}: ${s.from} → ${s.to} (${s.flightNumber ?? s.airline})`,
            `DESCRIPTION:${trip.name} · ${s.airline}${p.bookingCode ? ' · Reserva ' + p.bookingCode : ''}`,
            `LOCATION:${airportLabel(s.from)}`,
            'END:VEVENT',
          ].join('\r\n'),
        );
      }
    }
  }
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Rumbo Comun//ES', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n');
}

export function download(name: string, content: string, type = 'text/calendar') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const line = (f?: FlightOption) =>
  f ? `${dayLabel(f.date)} ${time(f.departure)}→${time(f.arrival)} ${f.airlines.join('/')} ${money(f.price)}` : 'a definir';

/** Resumen listo para pegar en el grupo de WhatsApp / Slack. */
export function summaryText(trip: Trip, url: string) {
  const rows = trip.participants.map((p) => {
    const st = p.status === 'comprado' ? '✅' : p.status === 'elegido' ? '🟡' : '⏳';
    return `${st} *${p.name}* (${airportLabel(p.origin)})\n   Ida: ${line(p.chosen?.ida)}\n   Vuelta: ${line(p.chosen?.vuelta)}`;
  });
  return `${trip.emoji} *${trip.name}* → ${trip.destinationProvince}\n\n${rows.join('\n')}\n\nOrganizalo acá: ${url}`;
}
