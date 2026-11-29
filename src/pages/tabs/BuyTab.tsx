import { useState } from 'react';
import { CalendarPlus, CheckCircle2, Circle, ExternalLink, MessageCircle, Plane, ShieldCheck, ShoppingCart, Ticket } from 'lucide-react';
import { airportLabel } from '../../../shared/airports';
import { isLocal } from '../../../shared/matching';
import { bookingLinks } from '../../../shared/links';
import type { FlightOption, Participant } from '../../../shared/types';
import { AirlineBadge, BuyModal } from '../../components/FlightCard';
import { Avatar, CopyButton, Empty } from '../../components/ui';
import { buildIcs, download, summaryText } from '../../lib/exporters';
import { dayLabel, money, time } from '../../lib/format';
import type { TabProps } from '../TripPage';
import { STANDALONE } from '../../lib/env';

export function BuyTab({ trip, act, me, goTo }: TabProps) {
  const travelers = trip.participants.filter((p) => !isLocal(p, trip));
  const bought = travelers.filter((p) => p.status === 'comprado').length;
  const total = travelers.reduce((a, p) => a + (p.chosen?.ida?.price ?? 0) + (p.chosen?.vuelta?.price ?? 0), 0);
  const shareUrl = `${location.origin}/t/${trip.id}`;
  const summary = summaryText(trip, shareUrl);

  if (!travelers.length) return <Empty icon={<Ticket />} title="Nadie necesita pasaje todavía">Sumá viajeros de otras provincias para organizar la compra.</Empty>;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <div className="card p-5">
          <div className="mb-2 flex items-end justify-between">
            <div>
              <h2 className="text-xl font-bold">Compra de pasajes</h2>
              <p className="text-sm text-ink-500">{bought} de {travelers.length} ya tienen su pasaje</p>
            </div>
            <div className="text-right">
              <div className="text-xs text-ink-500">Total elegido</div>
              <div className="text-xl font-extrabold tabular-nums">{money(total)}</div>
            </div>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-ink-100">
            <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-all" style={{ width: `${(bought / travelers.length) * 100}%` }} />
          </div>
        </div>

        {travelers.map((p) => <PersonTicket key={p.id} p={p} isMe={me?.id === p.id} act={act} goFlights={() => goTo('vuelos')} />)}
      </div>

      <aside className="space-y-4">
        <div className="card p-4">
          <h3 className="mb-1 font-bold">Avisale al grupo</h3>
          <p className="mb-3 text-sm text-ink-500">Resumen de quién vuela cuándo, listo para WhatsApp o Slack.</p>
          <pre className="scrollbar-thin mb-3 max-h-56 overflow-auto whitespace-pre-wrap rounded-xl bg-ink-50 p-3 text-xs">{summary}</pre>
          <div className="grid grid-cols-2 gap-2">
            <a className="btn bg-[#25d366] text-white hover:brightness-95" href={`https://wa.me/?text=${encodeURIComponent(summary)}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> WhatsApp</a>
            <CopyButton text={summary} />
          </div>
        </div>
        {!STANDALONE && <div className="card p-4">
          <h3 className="mb-1 font-bold">Agendá los vuelos</h3>
          <p className="mb-3 text-sm text-ink-500">Descargá un .ics para Google Calendar, Outlook o el iPhone.</p>
          <div className="grid gap-2">
            {me && (me.chosen?.ida || me.chosen?.vuelta) && (
              <button className="btn-outline" onClick={() => download(`vuelos-${me.name}.ics`, buildIcs(trip, [me]))}><CalendarPlus size={16} /> Mis vuelos</button>
            )}
            <button className="btn-outline" onClick={() => download(`${trip.name}.ics`, buildIcs(trip, trip.participants))}><CalendarPlus size={16} /> Vuelos de todo el grupo</button>
          </div>
        </div>}
        <div className="card space-y-2 p-4 text-sm text-ink-700">
          <h3 className="flex items-center gap-2 font-bold text-ink-900"><ShieldCheck size={16} className="text-emerald-600" /> Antes de pagar</h3>
          <p>• Las low cost (Flybondi, JetSMART) cobran aparte el equipaje en bodega y a veces el de mano: sumalo al comparar.</p>
          <p>• Revisá que el nombre coincida exacto con tu DNI.</p>
          <p>• En cabotaje alcanza con el DNI vigente (tarjeta o versión digital en Mi Argentina).</p>
          <p>• Si viajás por trabajo, pedí factura a nombre de la empresa.</p>
        </div>
      </aside>
    </div>
  );
}

function PersonTicket({ p, isMe, act, goFlights }: { p: Participant; isMe: boolean; act: TabProps['act']; goFlights: () => void }) {
  const [code, setCode] = useState(p.bookingCode ?? '');
  const done = p.status === 'comprado';
  const ida = p.chosen?.ida;
  const vuelta = p.chosen?.vuelta;
  const sameAirline = ida && vuelta && ida.airlines[0] === vuelta.airlines[0];

  return (
    <section className={`card overflow-hidden ${done ? 'border-emerald-200' : ''} ${isMe ? 'ring-2 ring-celeste-200' : ''}`}>
      <div className={`flex items-center gap-3 p-4 ${done ? 'bg-emerald-50' : ''}`}>
        <Avatar p={p} size={40} />
        <div className="flex-1">
          <div className="font-semibold">{p.name} {isMe && <span className="chip ml-1 bg-celeste-50 text-celeste-700">vos</span>}</div>
          <div className="text-sm text-ink-500">{airportLabel(p.origin)}</div>
        </div>
        <button
          onClick={() => act({ type: 'updateParticipant', id: p.id, patch: { status: done ? (ida || vuelta ? 'elegido' : 'buscando') : 'comprado', bookingCode: code || undefined } })}
          className={`btn py-2 ${done ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'border border-ink-100 bg-white text-ink-700 hover:border-emerald-300'}`}
        >
          {done ? <CheckCircle2 size={16} /> : <Circle size={16} />} {done ? 'Comprado' : 'Marcar comprado'}
        </button>
      </div>

      {!ida && !vuelta ? (
        <div className="flex items-center justify-between gap-3 border-t border-ink-100 p-4 text-sm text-ink-500">
          Todavía no eligió vuelos.
          <button className="btn-primary py-2" onClick={goFlights}><Plane size={15} /> Elegir</button>
        </div>
      ) : (
        <div className="grid gap-3 border-t border-ink-100 p-4 md:grid-cols-2">
          <Leg label="Ida" f={ida} />
          <Leg label="Vuelta" f={vuelta} />
          {sameAirline && ida && vuelta && (
            <div className="rounded-xl bg-celeste-50 p-3 text-sm md:col-span-2">
              <b>Tip:</b> ida y vuelta son con {ida.airlines[0]}. Podés sacarlos juntos en una sola compra:
              <div className="mt-2 flex flex-wrap gap-2">
                {bookingLinks({ from: ida.from, to: ida.to, date: ida.date, returnDate: vuelta.date }, ida.airlines).slice(0, 3).map((l) => (
                  <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="btn-outline py-1.5 text-xs">{l.label} ida+vuelta <ExternalLink size={12} /></a>
                ))}
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 md:col-span-2">
            <input className="input py-2 font-mono uppercase placeholder:font-sans placeholder:normal-case" placeholder="Código de reserva (ej: ABC123)" value={code} maxLength={12}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onBlur={() => code !== (p.bookingCode ?? '') && act({ type: 'updateParticipant', id: p.id, patch: { bookingCode: code || undefined } })} />
          </div>
        </div>
      )}
    </section>
  );
}

function Leg({ label, f }: { label: string; f?: FlightOption }) {
  const [open, setOpen] = useState(false);
  if (!f) return <div className="rounded-xl border border-dashed border-ink-100 p-3 text-sm text-ink-500">{label}: sin elegir</div>;
  return (
    <div className="rounded-xl border border-ink-100 p-3">
      <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-ink-500">
        {label} · {dayLabel(f.date)}
        <span className="text-sm normal-case tracking-normal text-ink-900">{money(f.price)}</span>
      </div>
      <AirlineBadge name={f.airlines[0]} logo={f.airlineLogo} />
      <div className="mt-1 text-sm">
        <b>{time(f.departure)}</b> {f.from} → <b>{time(f.arrival)}</b> {f.to} · {f.stops ? `${f.stops} escala` : 'directo'}
      </div>
      {f.segments[0]?.flightNumber && <div className="text-xs text-ink-500">Vuelo {f.segments.map((s) => s.flightNumber).join(' + ')}</div>}
      <button className="btn-sun mt-2 w-full py-2" onClick={() => setOpen(true)}><ShoppingCart size={15} /> Sacar este pasaje</button>
      <BuyModal open={open} onClose={() => setOpen(false)} f={f} />
    </div>
  );
}
