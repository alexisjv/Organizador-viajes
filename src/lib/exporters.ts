import type { FlightOption, Participant, Trip } from '../../shared/types';
import { airportLabel } from '../../shared/airports';
import { dayLabel, money, time } from './format';

const icsDate = (iso: string) => iso.replace(/[-:]/g, '').slice(0, 13) + '00';
const esc = (t: string) => t.replace(/[\\,;]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
const TZ = 'TZID=America/Argentina/Buenos_Aires';

/**
 * Archivo .ics (Google Calendar, Outlook, iPhone) con los vuelos elegidos y dos alarmas por vuelo:
 * cuando abre el check-in (48 h antes) y 3 h antes de salir. También suma la agenda del viaje.
 */
export function buildIcs(trip: Trip, people: Participant[]) {
  const stamp = `DTSTAMP:${icsDate(new Date().toISOString())}Z`;
  const events: string[] = [];
  for (const p of people) {
    for (const f of [p.chosen?.ida, p.chosen?.vuelta].filter(Boolean) as FlightOption[]) {
      f.segments.forEach((s, i) => {
        const lines = [
          'BEGIN:VEVENT',
          `UID:${trip.id}-${p.id}-${s.from}-${icsDate(s.departure)}@rumbocomun`,
          stamp,
          `DTSTART;${TZ}:${icsDate(s.departure)}`,
          `DTEND;${TZ}:${icsDate(s.arrival)}`,
          `SUMMARY:${esc(`✈️ ${p.name}: ${s.from} → ${s.to} (${s.flightNumber ?? s.airline})`)}`,
          `DESCRIPTION:${esc(`${trip.name} · ${s.airline}${p.bookingCode ? ' · Reserva ' + p.bookingCode : ''}`)}`,
          `LOCATION:${esc(airportLabel(s.from))}`,
        ];
        if (i === 0) {
          lines.push(
            'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`Abre el check-in de ${s.airline}`)}`, 'TRIGGER:-PT48H', 'END:VALARM',
            'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Tu vuelo sale en 3 horas', 'TRIGGER:-PT3H', 'END:VALARM',
          );
        }
        lines.push('END:VEVENT');
        events.push(lines.join('\r\n'));
      });
    }
  }
  const ids = new Set(people.map((p) => p.id));
  const everyone = people.length >= trip.participants.length;
  for (const a of trip.activities ?? []) {
    if (!everyone && !a.attendees.some((x) => ids.has(x))) continue;
    const lines = ['BEGIN:VEVENT', `UID:${trip.id}-act-${a.id}@rumbocomun`, stamp];
    if (a.time) {
      const [h, m] = a.time.split(':').map(Number);
      const end = Math.min(23 * 60 + 59, h * 60 + m + 90);
      lines.push(`DTSTART;${TZ}:${icsDate(`${a.date}T${a.time}`)}`, `DTEND;${TZ}:${icsDate(`${a.date}T${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${a.date.replaceAll('-', '')}`);
    }
    lines.push(`SUMMARY:${esc(a.title)}`, `DESCRIPTION:${esc(trip.name)}`);
    if (a.place) lines.push(`LOCATION:${esc(a.place)}`);
    lines.push('END:VEVENT');
    events.push(lines.join('\r\n'));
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
  const lodging = trip.lodging ? `\n\n🏠 *${trip.lodging.name}*: ${trip.lodging.address}` : '';
  return `${trip.emoji} *${trip.name}* → ${trip.destinationProvince}\n\n${rows.join('\n')}${lodging}\n\nOrganizalo acá: ${url}`;
}
