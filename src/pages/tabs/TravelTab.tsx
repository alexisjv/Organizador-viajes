import { useEffect, useMemo, useState } from 'react';
import { BedDouble, CalendarPlus, Car, Check, ExternalLink, Luggage, MapPin, Navigation, Plus, Sparkles, Ticket, Trash2, Users } from 'lucide-react';
import { nanoid } from 'nanoid';
import { airportByIata, airportLabel } from '../../../shared/airports';
import { dateRange, isLocal } from '../../../shared/matching';
import { checkinInfo, checkinState, countdown, directionsUrl, fmtHM, nowInArgentina, packingSuggestions, transferGroups, weatherLabel } from '../../../shared/travel';
import type { FlightOption, PackingItem, Participant, WeatherResult } from '../../../shared/types';
import { Avatar, Modal } from '../../components/ui';
import { celebrate } from '../../components/Confetti';
import { api } from '../../lib/api';
import { STANDALONE } from '../../lib/env';
import { buildIcs, download } from '../../lib/exporters';
import { dayNum, duration, monthShort, time } from '../../lib/format';
import type { TabProps } from '../TripPage';
import { Empty } from './DatesTab';

const wdShort = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '');
const niceDate = (d: string) => `${wdShort(d)} ${dayNum(d)} ${monthShort(d)}`;

/** Fechas del viaje: las de los vuelos elegidos o, si no hay, las fechas seleccionadas. */
function useTripDates(trip: TabProps['trip'], selected: TabProps['selected']) {
  return useMemo(() => {
    const idas = trip.participants.map((p) => p.chosen?.ida).filter(Boolean) as FlightOption[];
    const vueltas = trip.participants.map((p) => p.chosen?.vuelta).filter(Boolean) as FlightOption[];
    const start = idas.length ? idas.map((f) => f.date).sort()[0] : selected?.arrive;
    const end = vueltas.length ? vueltas.map((f) => f.date).sort().at(-1) : selected?.depart;
    const firstDeparture = idas.map((f) => f.departure).sort()[0] ?? (start ? `${start}T08:00` : undefined);
    return { start, end, firstDeparture };
  }, [trip.participants, selected]);
}

export function TravelTab({ trip, act, me, selected, goTo }: TabProps) {
  const { start, end, firstDeparture } = useTripDates(trip, selected);
  const [now, setNow] = useState(nowInArgentina);
  useEffect(() => {
    const id = setInterval(() => setNow(nowInArgentina()), 30_000);
    return () => clearInterval(id);
  }, []);
  const [weather, setWeather] = useState<WeatherResult | null>(null);
  const [wxError, setWxError] = useState<string | null>(null);
  useEffect(() => {
    if (!start || !end) return;
    let alive = true;
    api.weather(trip.destinations[0], start, end).then((w) => alive && setWeather(w)).catch(() => alive && setWxError(STANDALONE ? 'El clima real aparece en la app publicada' : 'No pudimos cargar el clima ahora. Probá de nuevo en un rato'));
    return () => { alive = false; };
  }, [trip.destinations, start, end]);

  if (!start || !end) {
    return <Empty emoji="🧳" title="Primero definan las fechas"><button className="btn-primary mt-4" onClick={() => goTo('fechas')}>Elegir fechas</button></Empty>;
  }

  return (
    <div className="space-y-5">
      <CountdownHero trip={trip} start={start} end={end} firstDeparture={firstDeparture!} now={now} />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="min-w-0 space-y-5">
          <Arrivals trip={trip} goTo={goTo} />
          <Checkins trip={trip} now={now} me={me} />
          <Lodging trip={trip} act={act} />
        </div>
        <div className="min-w-0 space-y-5">
          <Weather weather={weather} error={wxError} />
          <Agenda trip={trip} act={act} me={me} start={start} end={end} />
          <Packing trip={trip} act={act} me={me} weather={weather} nights={Math.max(1, dateRange(start, end).length - 1)} />
        </div>
      </div>
    </div>
  );
}

function CountdownHero({ trip, start, end, firstDeparture, now }: { trip: TabProps['trip']; start: string; end: string; firstDeparture: string; now: string }) {
  const c = countdown(firstDeparture, now);
  const today = now.slice(0, 10);
  const during = today >= start && today <= end;
  const after = today > end;
  const travelers = trip.participants.filter((p) => !isLocal(p, trip));
  const ready = travelers.filter((p) => p.status === 'comprado').length;
  const dayN = during ? dateRange(start, today).length : 0;
  const total = dateRange(start, end).length;

  return (
    <section className="card relative overflow-hidden p-6 text-white sm:p-8" style={{ background: 'linear-gradient(135deg, var(--t-from), var(--t-to))' }}>
      <span className="pointer-events-none absolute -right-6 -top-8 text-[9rem] opacity-20 animate-fly" aria-hidden>{trip.emoji}</span>
      <p className="eyebrow !text-white/80">{after ? 'Viaje terminado' : during ? '¡Están de viaje!' : 'Faltan'}</p>
      {after ? (
        <h2 className="mt-1 text-3xl font-extrabold sm:text-4xl">¿Qué tal estuvo? 🙌</h2>
      ) : during ? (
        <h2 className="mt-1 text-3xl font-extrabold sm:text-4xl">Día {dayN} de {total}</h2>
      ) : (
        <div className="mt-2 flex items-end gap-2 sm:gap-3">
          {[[c.days, c.days === 1 ? 'día' : 'días'], [c.hours, 'horas'], [c.minutes, 'min']].map(([n, l]) => (
            <div key={l as string} className="text-center">
              <div key={n as number} className="min-w-[4.2rem] animate-flip rounded-2xl bg-black/20 px-3 py-2 font-display text-4xl font-extrabold tabular-nums backdrop-blur [perspective:400px] sm:min-w-[5.5rem] sm:text-5xl">{String(n).padStart(2, '0')}</div>
              <div className="mt-1 text-xs font-semibold text-white/80">{l}</div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-4 max-w-md text-sm text-white/90">
        {niceDate(start)} → {niceDate(end)} · {airportLabel(trip.destinations[0])}
        {travelers.length > 0 && <> · <b>{ready} de {travelers.length}</b> con pasaje</>}
      </p>
    </section>
  );
}

function Section({ icon, title, children, action }: { icon: React.ReactNode; title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="card animate-rise p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2.5 text-lg font-bold">
          <span className="grid h-9 w-9 place-items-center rounded-2xl bg-[var(--t-soft)] text-[var(--t-ink)]">{icon}</span>
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function Arrivals({ trip, goTo }: Pick<TabProps, 'trip' | 'goTo'>) {
  const ida = transferGroups(trip, 'ida');
  const vuelta = transferGroups(trip, 'vuelta');
  const withFlights = trip.participants.filter((p) => p.chosen?.ida);
  if (!withFlights.length) {
    return (
      <Section icon={<Car size={18} />} title="Llegadas y traslados">
        <p className="text-sm text-ink-500">Cuando cada uno elija su vuelo, acá ves quién llega cuándo y quiénes pueden compartir el taxi o remís.</p>
        <button className="btn-outline mt-3" onClick={() => goTo('pasajes')}><Ticket size={15} /> Ir a pasajes</button>
      </Section>
    );
  }
  return (
    <Section icon={<Car size={18} />} title="Llegadas y traslados">
      <div className="stagger space-y-3">
        {ida.map((g, i) => (
          <div key={i} className="rounded-2xl bg-ink-50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex -space-x-2">{g.people.map((a) => <Avatar key={a.p.id} p={a.p} size={30} ring />)}</span>
              <span className="chip bg-[var(--t-soft)] text-[var(--t-ink)]">{airportByIata(g.airport)?.city} ({g.airport})</span>
            </div>
            <ul className="mt-2 space-y-1 text-sm">
              {g.people.map((a) => (
                <li key={a.p.id} className="flex justify-between gap-2">
                  <span><b>{a.p.name.split(' ')[0]}</b> llega {niceDate(a.f.arrival.slice(0, 10))} a las <b>{time(a.f.arrival)}</b></span>
                  <span className="text-ink-500">{a.f.segments.at(-1)?.flightNumber ?? a.f.airlines[0]}</span>
                </li>
              ))}
            </ul>
            {g.people.length > 1 ? (
              <p className="mt-2 text-sm font-semibold text-emerald-700">🚕 Compartan el traslado: se juntan a las {fmtHM(g.meetAt)}{g.waitMin > 0 ? ` (la espera máxima es de ${duration(g.waitMin)})` : ''}.</p>
            ) : (
              <p className="mt-2 text-sm text-ink-500">Llega solo/a en ese horario.</p>
            )}
          </div>
        ))}
      </div>
      {vuelta.length > 0 && (
        <>
          <p className="eyebrow mb-2 mt-5">Regreso</p>
          <div className="space-y-2">
            {vuelta.map((g, i) => (
              <div key={i} className="flex items-center gap-3 rounded-2xl bg-ink-50 p-3 text-sm">
                <span className="flex -space-x-2">{g.people.map((a) => <Avatar key={a.p.id} p={a.p} size={26} ring />)}</span>
                <span className="flex-1">
                  {g.people.length > 1 ? <>Salgan juntos para estar en {g.airport} a las <b>{fmtHM(g.meetAt)}</b></> : <><b>{g.people[0].p.name.split(' ')[0]}</b>: estar en {g.airport} a las <b>{fmtHM(g.meetAt)}</b></>}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </Section>
  );
}

function Checkins({ trip, now, me }: { trip: TabProps['trip']; now: string; me?: Participant }) {
  const rows = trip.participants.flatMap((p) => (['ida', 'vuelta'] as const).map((dir) => ({ p, dir, f: p.chosen?.[dir] })).filter((r) => r.f)) as { p: Participant; dir: 'ida' | 'vuelta'; f: FlightOption }[];
  rows.sort((a, b) => a.f.departure.localeCompare(b.f.departure));
  return (
    <Section icon={<Ticket size={18} />} title="Check-in"
      action={!STANDALONE && me && (me.chosen?.ida || me.chosen?.vuelta) ? (
        <button className="btn-outline px-3 py-1.5 text-xs" onClick={() => download(`recordatorios-${me.name}.ics`, buildIcs(trip, [me]))} title="Agrega tus vuelos al calendario con alarmas de check-in">
          <CalendarPlus size={14} /> Recordatorios
        </button>
      ) : undefined}>
      {!rows.length ? (
        <p className="text-sm text-ink-500">Acá vas a ver cuándo abre el check-in de cada vuelo (en cabotaje suele abrir 48 h antes).</p>
      ) : (
        <ul className="stagger space-y-2">
          {rows.map(({ p, dir, f }) => {
            const st = checkinState(f, now);
            const info = checkinInfo(f.airlines[0]);
            const opens = st.minutesToOpen > 0 ? (st.minutesToOpen < 1440 ? `abre en ${duration(st.minutesToOpen)}` : `abre el ${niceDate(st.opensAt.slice(0, 10))} ${st.opensAt.slice(11)}`) : '';
            return (
              <li key={p.id + dir} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-ink-50 p-3">
                <Avatar p={p} size={30} />
                <div className="min-w-[10rem] flex-1 text-sm">
                  <div className="font-semibold">{p.name.split(' ')[0]} · {dir} <span className="whitespace-nowrap">{f.segments[0]?.flightNumber ?? ''}</span></div>
                  <div className="truncate text-xs text-ink-500">{niceDate(f.date)} {time(f.departure)} · {info.note}</div>
                </div>
                {st.state === 'abierto' ? (
                  <a href={info.url} target="_blank" rel="noopener noreferrer" className="btn-sun px-3 py-1.5 text-xs">¡Abierto! <ExternalLink size={12} /></a>
                ) : st.state === 'falta' ? (
                  <a href={info.url} target="_blank" rel="noopener noreferrer" className="chip ml-auto whitespace-nowrap bg-paper py-1 text-ink-700 shadow-sm">{opens}</a>
                ) : (
                  <span className="chip bg-ink-100 text-ink-500">Cerrado</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function Lodging({ trip, act }: Pick<TabProps, 'trip' | 'act'>) {
  const [edit, setEdit] = useState(false);
  const l = trip.lodging;
  const [f, setF] = useState({ name: l?.name ?? '', address: l?.address ?? '', checkIn: l?.checkIn ?? '', checkOut: l?.checkOut ?? '', notes: l?.notes ?? '' });
  return (
    <Section icon={<BedDouble size={18} />} title="Alojamiento" action={l && <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setEdit(true)}>Editar</button>}>
      {l ? (
        <div>
          <div className="font-bold">{l.name}</div>
          <div className="flex items-start gap-1.5 text-sm text-ink-500"><MapPin size={14} className="mt-0.5 shrink-0" /> {l.address}</div>
          {(l.checkIn || l.checkOut) && <div className="mt-1 text-sm text-ink-500">Entrada {l.checkIn || '—'} · Salida {l.checkOut || '—'}</div>}
          {l.notes && <p className="mt-2 rounded-2xl bg-ink-50 p-3 text-sm">{l.notes}</p>}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a className="btn-primary" href={directionsUrl(`${l.address}, ${trip.destinationProvince}, Argentina`)} target="_blank" rel="noopener noreferrer"><Navigation size={15} /> Cómo llegar</a>
            <a className="btn-outline" href={directionsUrl(`${l.address}, ${trip.destinationProvince}, Argentina`, trip.destinations[0])} target="_blank" rel="noopener noreferrer">Desde el aeropuerto</a>
          </div>
        </div>
      ) : (
        <button className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-ink-100 p-4 text-left text-sm text-ink-500 transition hover:border-[var(--t-from)] hover:text-ink-900" onClick={() => setEdit(true)}>
          <Plus size={18} /> Cargá dónde se van a alojar, así todos tienen la dirección y el "Cómo llegar".
        </button>
      )}
      <Modal open={edit} onClose={() => setEdit(false)} title="Alojamiento">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!f.name.trim() || !f.address.trim()) return; act({ type: 'setLodging', lodging: { name: f.name.trim(), address: f.address.trim(), checkIn: f.checkIn || undefined, checkOut: f.checkOut || undefined, notes: f.notes.trim() || undefined } }); setEdit(false); }}>
          <div><label className="label" htmlFor="l-name">Nombre</label><input id="l-name" className="input" placeholder="Ej: Cabaña Los Coihues" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><label className="label" htmlFor="l-addr">Dirección</label><input id="l-addr" className="input" placeholder="Ej: Av. Bustillo km 7,5, Bariloche" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="l-in">Entrada</label><input id="l-in" type="time" className="input" value={f.checkIn} onChange={(e) => setF({ ...f, checkIn: e.target.value })} /></div>
            <div><label className="label" htmlFor="l-out">Salida</label><input id="l-out" type="time" className="input" value={f.checkOut} onChange={(e) => setF({ ...f, checkOut: e.target.value })} /></div>
          </div>
          <div><label className="label" htmlFor="l-notes">Notas <span className="font-normal text-ink-500">(código de la puerta, contacto…)</span></label><textarea id="l-notes" className="input min-h-20" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
          <div className="flex gap-2">
            {l && <button type="button" className="btn-ghost text-rose-600" onClick={() => { act({ type: 'setLodging', lodging: null }); setEdit(false); }}><Trash2 size={15} /></button>}
            <button className="btn-primary flex-1" disabled={!f.name.trim() || !f.address.trim()}>Guardar</button>
          </div>
        </form>
      </Modal>
    </Section>
  );
}

function Weather({ weather, error }: { weather: WeatherResult | null; error: string | null }) {
  return (
    <Section icon={<span className="text-lg">🌤️</span>} title="Clima">
      {!weather ? (
        error ? <p className="text-sm text-ink-500">{error}.</p> : <div className="flex gap-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-28 flex-1 rounded-2xl" />)}</div>
      ) : (
        <>
          <div className="scrollbar-thin -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {weather.days.map((d, i) => {
              const w = weatherLabel(d.code);
              return (
                <div key={d.date} className="min-w-[5.2rem] flex-1 animate-rise rounded-2xl bg-ink-50 p-2.5 text-center" style={{ animationDelay: `${i * 50}ms` }}>
                  <div className="text-xs font-semibold capitalize text-ink-500">{wdShort(d.date)} {dayNum(d.date)}</div>
                  <div className="my-1 text-3xl" title={w.text}>{w.emoji}</div>
                  <div className="text-sm font-bold tabular-nums">{d.max != null ? Math.round(d.max) : '–'}° <span className="font-normal text-ink-500">{d.min != null ? Math.round(d.min) : '–'}°</span></div>
                  {d.rainProb != null && d.rainProb > 0 && <div className="text-[11px] text-sky-700">💧 {d.rainProb}%</div>}
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-ink-500">{weather.kind === 'historico' ? 'Falta para el pronóstico: esto es lo que hizo esos mismos días el año pasado.' : 'Pronóstico real para esos días.'} Fuente: Open-Meteo.</p>
        </>
      )}
    </Section>
  );
}

function Agenda({ trip, act, me, start, end }: Pick<TabProps, 'trip' | 'act' | 'me'> & { start: string; end: string }) {
  const days = dateRange(start, end);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ date: start, time: '', title: '', place: '' });
  const byDay = days.map((d) => ({ d, items: trip.activities.filter((a) => a.date === d) }));
  return (
    <Section icon={<Users size={18} />} title="Agenda" action={<button className="btn-outline px-3 py-1.5 text-xs" onClick={() => setOpen(true)}><Plus size={14} /> Agregar</button>}>
      <ol className="relative space-y-4 border-l-2 border-dashed border-ink-100 pl-5">
        {byDay.map(({ d, items }) => (
          <li key={d} className="relative">
            <span className="absolute -left-[1.72rem] top-0.5 grid h-5 w-5 place-items-center rounded-full bg-[var(--t-from)] text-[10px] font-bold text-white">{dayNum(d)}</span>
            <div className="text-sm font-bold capitalize">{niceDate(d)}{d === start ? ' · llegada' : d === end ? ' · regreso' : ''}</div>
            {items.length === 0 ? (
              <button className="text-xs text-ink-500 hover:text-ink-900" onClick={() => { setF({ ...f, date: d }); setOpen(true); }}>+ sumar algo para este día</button>
            ) : (
              <ul className="mt-1.5 space-y-1.5">
                {items.map((a) => {
                  const going = me ? a.attendees.includes(me.id) : false;
                  return (
                    <li key={a.id} className="group flex items-center gap-2 rounded-2xl bg-ink-50 px-3 py-2">
                      <span className="w-11 text-xs font-bold tabular-nums text-ink-500">{a.time ?? '—'}</span>
                      <span className="min-w-0 flex-1 text-sm"><b className="block truncate">{a.title}</b>{a.place && <span className="block truncate text-xs text-ink-500">{a.place}</span>}</span>
                      <span className="flex -space-x-1.5">{a.attendees.slice(0, 4).map((id) => { const p = trip.participants.find((x) => x.id === id); return p ? <Avatar key={id} p={p} size={20} ring /> : null; })}</span>
                      {me && <button onClick={() => act({ type: 'toggleAttend', id: a.id, participantId: me.id })} className={`chip py-1 transition active:scale-90 ${going ? 'bg-emerald-500 text-white' : 'bg-paper text-ink-700 shadow-sm'}`}>{going ? <><Check size={11} /> Voy</> : 'Voy'}</button>}
                      <button className="opacity-0 transition group-hover:opacity-100" onClick={() => act({ type: 'removeActivity', id: a.id })} aria-label="Borrar"><Trash2 size={13} className="text-ink-300" /></button>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        ))}
      </ol>
      <Modal open={open} onClose={() => setOpen(false)} title="Nueva actividad">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!f.title.trim()) return; act({ type: 'addActivity', activity: { id: nanoid(8), date: f.date, time: f.time || undefined, title: f.title.trim(), place: f.place.trim() || undefined, attendees: me ? [me.id] : [] } }); setF({ ...f, title: '', place: '', time: '' }); setOpen(false); }}>
          <div><label className="label" htmlFor="a-title">¿Qué hacemos?</label><input id="a-title" className="input" placeholder={trip.purpose === 'trabajo' ? 'Ej: Reunión de planificación' : 'Ej: Excursión al Cerro Catedral'} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="a-date">Día</label><select id="a-date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })}>{days.map((d) => <option key={d} value={d}>{niceDate(d)}</option>)}</select></div>
            <div><label className="label" htmlFor="a-time">Hora</label><input id="a-time" type="time" className="input" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></div>
          </div>
          <div><label className="label" htmlFor="a-place">Lugar <span className="font-normal text-ink-500">(opcional)</span></label><input id="a-place" className="input" value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} /></div>
          <button className="btn-primary w-full" disabled={!f.title.trim()}>Agregar a la agenda</button>
        </form>
      </Modal>
    </Section>
  );
}

const CAT: Record<PackingItem['category'], string> = { documentos: '🪪', ropa: '👕', tecnologia: '🔌', salud: '🧴', trabajo: '💼', otros: '🎒' };

function Packing({ trip, act, me, weather, nights }: Pick<TabProps, 'trip' | 'act' | 'me'> & { weather: WeatherResult | null; nights: number }) {
  const [text, setText] = useState('');
  const mine = me ? trip.packing.filter((i) => i.doneBy.includes(me.id)).length : 0;
  const pct = trip.packing.length ? Math.round((mine / trip.packing.length) * 100) : 0;
  const suggest = () => {
    act({ type: 'addPacking', items: packingSuggestions(trip, weather, nights).map(([t, category]) => ({ id: nanoid(6), text: t, category, doneBy: [] })) });
  };
  const toggle = (it: PackingItem) => {
    if (!me) return;
    const willBeDone = !it.doneBy.includes(me.id);
    act({ type: 'togglePacked', id: it.id, participantId: me.id });
    if (willBeDone && mine + 1 === trip.packing.length) celebrate(0.8);
  };
  return (
    <Section icon={<Luggage size={18} />} title="Qué llevar" action={trip.packing.length > 0 && me ? <span className="chip bg-[var(--t-soft)] text-[var(--t-ink)]">Tu valija: {pct}%</span> : undefined}>
      {trip.packing.length === 0 ? (
        <button className="btn-primary w-full py-3" onClick={suggest}><Sparkles size={16} /> Armar la lista {weather ? 'según el clima' : 'sugerida'}</button>
      ) : (
        <>
          {me && <div className="mb-3 h-2 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${pct}%` }} /></div>}
          <ul className="space-y-1">
            {trip.packing.map((it) => {
              const done = me ? it.doneBy.includes(me.id) : false;
              return (
                <li key={it.id} className="group flex items-center gap-3 rounded-xl px-2 py-1.5 transition hover:bg-ink-50">
                  <button onClick={() => toggle(it)} disabled={!me} className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg border-2 transition active:scale-75 ${done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-ink-300'}`} aria-label={done ? 'Desmarcar' : 'Ya lo guardé'}>
                    {done && <Check size={14} strokeWidth={3} className="animate-pop" />}
                  </button>
                  <span className="text-base">{CAT[it.category]}</span>
                  <span className={`flex-1 text-sm transition ${done ? 'text-ink-300 line-through' : ''}`}>{it.text}</span>
                  <span className="flex -space-x-1.5">{it.doneBy.filter((x) => x !== me?.id).slice(0, 3).map((id) => { const p = trip.participants.find((x) => x.id === id); return p ? <Avatar key={id} p={p} size={18} ring /> : null; })}</span>
                  <button className="opacity-0 transition group-hover:opacity-100" onClick={() => act({ type: 'removePacking', id: it.id })} aria-label="Borrar"><Trash2 size={13} className="text-ink-300" /></button>
                </li>
              );
            })}
          </ul>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; act({ type: 'addPacking', items: [{ id: nanoid(6), text: text.trim(), category: 'otros', doneBy: [] }] }); setText(''); }}>
            <input className="input py-2" placeholder="Agregar algo…" value={text} onChange={(e) => setText(e.target.value)} aria-label="Agregar a la lista" />
            <button className="btn-outline py-2" aria-label="Agregar"><Plus size={16} /></button>
          </form>
          {weather && <button className="mt-2 text-xs font-semibold text-ink-500 hover:text-ink-900" onClick={suggest}>+ Sumar sugerencias según el clima</button>}
        </>
      )}
    </Section>
  );
}

