import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, MessageCircle, Plane, RefreshCw, ShoppingBag } from 'lucide-react';
import { airportByIata } from '../../../shared/airports';
import { addDays, isLocal } from '../../../shared/matching';
import { syncPick } from '../../../shared/sync';
import { airlineDirectLink, bookingLinks, googleFlightsUrl } from '../../../shared/links';
import type { FlightOption, Participant, SearchResult } from '../../../shared/types';
import { AirlineBadge, FlightCard } from '../../components/FlightCard';
import { Avatar, Modal } from '../../components/ui';
import { summaryText } from '../../lib/exporters';
import { dayNum, duration, minutesOfDay, money, monthShort, time } from '../../lib/format';
import { useSearch } from '../../lib/useData';
import { STANDALONE } from '../../lib/env';
import type { TabProps } from '../TripPage';
import { Empty } from './DatesTab';
import { celebrate } from '../../components/Confetti';

type Dir = 'ida' | 'vuelta';
const MODES = [
  { label: '💸 Más barato', value: 0 },
  { label: '⚖️ Equilibrado', value: 12_000 },
  { label: '🤝 Llegar juntos', value: 45_000 },
];
const wdShort = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '');
const niceDate = (d: string) => `${wdShort(d)} ${dayNum(d)} ${monthShort(d)}`;

export function TicketsTab({ trip, act, me, selected, setSelected, goTo }: TabProps) {
  const [results, setResults] = useState<Record<string, SearchResult | null>>({});
  const [mode, setMode] = useState(1);
  const [changing, setChanging] = useState<{ p: Participant; dir: Dir } | null>(null);
  const travelers = useMemo(() => trip.participants.filter((p) => !isLocal(p, trip)), [trip]);
  const onData = useCallback((k: string, r: SearchResult | null) => setResults((s) => (s[k] === r ? s : { ...s, [k]: r })), []);

  const suggestion = useMemo(() => {
    const w = MODES[mode].value;
    const ida = syncPick(travelers.map((p) => (results[`${p.id}ida`]?.options ?? []).slice(0, 25)), 'arrival', w, trip.arrivalTarget);
    const vuelta = syncPick(travelers.map((p) => (results[`${p.id}vuelta`]?.options ?? []).slice(0, 25)), 'departure', w);
    const map = new Map<string, { ida?: FlightOption; vuelta?: FlightOption }>();
    travelers.forEach((p, i) => map.set(p.id, { ida: ida.picks[i], vuelta: vuelta.picks[i] }));
    return map;
  }, [results, mode, travelers, trip.arrivalTarget]);

  if (!travelers.length) {
    return <Empty emoji="🎫" title="Nadie necesita pasaje todavía">Sumá viajeros de otras provincias en <b>Quiénes van</b>.</Empty>;
  }
  if (!selected) {
    return <Empty emoji="🗓️" title="Primero elijamos fechas"><button className="btn-primary mt-4" onClick={() => goTo('fechas')}>Elegir fechas</button></Empty>;
  }

  // Vuelo que se muestra: el elegido (si es de estas fechas) o el sugerido.
  const pick = (p: Participant, dir: Dir) => {
    const chosen = p.chosen?.[dir];
    const date = dir === 'ida' ? selected.arrive : selected.depart;
    if (chosen && chosen.date === date) return { f: chosen, chosen: true };
    return { f: suggestion.get(p.id)?.[dir], chosen: false };
  };
  const bought = travelers.filter((p) => p.status === 'comprado').length;
  const arrivals = travelers.map((p) => ({ p, f: pick(p, 'ida').f })).filter((x) => x.f) as { p: Participant; f: FlightOption }[];
  const shareUrl = `${location.origin}/t/${trip.id}`;

  return (
    <div className="space-y-5">
      {travelers.map((p) => <PersonData key={p.id} p={p} trip={trip} arrive={selected.arrive} depart={selected.depart} onData={onData} />)}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold">Pasajes</h2>
          <button onClick={() => goTo('fechas')} className="mt-0.5 text-ink-500 hover:text-ink-900">
            <span className="font-semibold capitalize text-ink-900">{niceDate(selected.arrive)} → {niceDate(selected.depart)}</span> · cambiar
          </button>
        </div>
        <div className="w-full sm:w-auto sm:text-right">
          <div className="text-sm font-semibold">{bought} de {travelers.length} ya tienen pasaje</div>
          <div className="mt-1 h-2 w-full overflow-hidden sm:w-40 rounded-full bg-ink-100">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(bought / travelers.length) * 100}%` }} />
          </div>
        </div>
      </div>

      <div className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <div className="flex rounded-full bg-ink-100/70 p-1">
          {MODES.map((m, i) => (
            <button key={m.label} onClick={() => setMode(i)} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition sm:text-sm ${mode === i ? 'bg-paper shadow-sm' : 'text-ink-500'}`}>{m.label}</button>
          ))}
        </div>
        <ArrivalStrip arrivals={arrivals} target={trip.arrivalTarget} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        {travelers.map((p) => (
          <BoardingPass key={p.id} p={p} trip={trip} isMe={me?.id === p.id}
            ida={pick(p, 'ida')} vuelta={pick(p, 'vuelta')}
            loading={!results[`${p.id}ida`] || !results[`${p.id}vuelta`]}
            onChange={(dir) => setChanging({ p, dir })}
            act={act}
          />
        ))}
      </div>

      {!STANDALONE && (
        <a className="btn w-full bg-[#25d366] py-3 text-white hover:brightness-95" href={`https://wa.me/?text=${encodeURIComponent(summaryText(trip, shareUrl))}`} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={18} /> Mandar el resumen al grupo
        </a>
      )}

      {changing && (
        <ChangeFlight
          p={changing.p} dir={changing.dir} trip={trip}
          date={changing.dir === 'ida' ? selected.arrive : selected.depart}
          current={pick(changing.p, changing.dir).f}
          onClose={() => setChanging(null)}
          onPick={(f) => { act({ type: 'chooseFlight', participantId: changing.p.id, direction: changing.dir, flight: f }); setChanging(null); }}
          onOtherDate={(d) => { setSelected(changing.dir === 'ida' ? `${d}_${selected.depart > d ? selected.depart : addDays(d, trip.nights)}` : `${selected.arrive}_${d}`); setChanging(null); }}
        />
      )}
    </div>
  );
}

/** Busca (sin mostrar nada) los vuelos de ida y vuelta de una persona. */
function PersonData({ p, trip, arrive, depart, onData }: { p: Participant; trip: TabProps['trip']; arrive: string; depart: string; onData: (k: string, r: SearchResult | null) => void }) {
  const ida = useSearch(p.origin, trip.destinations, arrive);
  const vuelta = useSearch(trip.destinations[0], [p.origin], depart);
  useEffect(() => onData(`${p.id}ida`, ida.data), [ida.data, p.id, onData]);
  useEffect(() => onData(`${p.id}vuelta`, vuelta.data), [vuelta.data, p.id, onData]);
  return null;
}

function ArrivalStrip({ arrivals, target }: { arrivals: { p: Participant; f: FlightOption }[]; target?: string }) {
  if (arrivals.length < 2) return <p className="text-sm text-ink-500">Elegí cómo priorizar: precio o llegar a horarios parecidos.</p>;
  const mins = arrivals.map((a) => minutesOfDay(a.f.arrival));
  const lo = Math.min(...mins);
  const hi = Math.max(...mins);
  const from = Math.max(0, Math.floor(lo / 60) - 1) * 60;
  const to = Math.min(24 * 60, Math.ceil(Math.max(hi, target ? +target.slice(0, 2) * 60 : 0) / 60 + 1) * 60);
  const pos = (m: number) => `${((m - from) / Math.max(60, to - from)) * 100}%`;
  return (
    <div className="min-w-0 flex-1">
      <div className="mb-1.5 text-sm">
        Llegan entre las <b>{time(arrivals[mins.indexOf(lo)].f.arrival)}</b> y las <b>{time(arrivals[mins.indexOf(hi)].f.arrival)}</b>
        <span className={`ml-2 chip ${hi - lo <= 120 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{duration(hi - lo)} de diferencia</span>
      </div>
      <div className="relative h-8">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-ink-100" />
        <div className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-[var(--t-from)] opacity-40" style={{ left: pos(lo), width: `calc(${pos(hi)} - ${pos(lo)})` }} />
        {target && <div className="absolute bottom-0 top-0 w-0.5 bg-rose-400" style={{ left: pos(+target.slice(0, 2) * 60 + +target.slice(3, 5)) }} title={`Límite ${target}`} />}
        {arrivals.map(({ p, f }, i) => (
          <span key={p.id} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: pos(minutesOfDay(f.arrival)), zIndex: i }} title={`${p.name}: ${time(f.arrival)}`}>
            <Avatar p={p} size={24} ring />
          </span>
        ))}
      </div>
    </div>
  );
}

function BoardingPass({ p, trip, isMe, ida, vuelta, loading, onChange, act }: { p: Participant; trip: TabProps['trip']; isMe: boolean; ida: { f?: FlightOption; chosen: boolean }; vuelta: { f?: FlightOption; chosen: boolean }; loading: boolean; onChange: (d: Dir) => void; act: TabProps['act'] }) {
  const [buy, setBuy] = useState(false);
  const [code, setCode] = useState(p.bookingCode ?? '');
  const done = p.status === 'comprado';
  const total = (ida.f?.price ?? 0) + (vuelta.f?.price ?? 0);
  const a = airportByIata(p.origin);
  const d = airportByIata(trip.destinations[0]);

  const markBought = () => {
    // Guardar qué vuelos compró (los que se muestran), para el check-in y los traslados.
    if (ida.f && !ida.chosen) act({ type: 'chooseFlight', participantId: p.id, direction: 'ida', flight: ida.f });
    if (vuelta.f && !vuelta.chosen) act({ type: 'chooseFlight', participantId: p.id, direction: 'vuelta', flight: vuelta.f });
    act({ type: 'updateParticipant', id: p.id, patch: { status: 'comprado' } });
    const others = trip.participants.filter((x) => x.id !== p.id && !isLocal(x, trip));
    celebrate(others.every((x) => x.status === 'comprado') ? 2.5 : 1);
  };
  const openBuy = () => {
    // Al ir a comprar, lo sugerido pasa a ser lo elegido (así el resumen del grupo queda bien).
    if (ida.f && !ida.chosen) act({ type: 'chooseFlight', participantId: p.id, direction: 'ida', flight: ida.f });
    if (vuelta.f && !vuelta.chosen) act({ type: 'chooseFlight', participantId: p.id, direction: 'vuelta', flight: vuelta.f });
    setBuy(true);
  };

  return (
    <article className={`card relative overflow-hidden ${isMe ? 'ring-2 ring-[var(--t-from)]/40' : ''}`}>
      {done && (
        <span className="pointer-events-none absolute right-6 top-14 z-10 animate-stamp rounded-xl border-4 border-emerald-500 px-3 py-1 font-display text-2xl font-extrabold uppercase tracking-wider text-emerald-500 opacity-80" aria-hidden>
          ¡Listo!
        </span>
      )}
      <header className="flex items-center gap-3 px-5 pt-4">
        <Avatar p={p} size={36} />
        <div className="min-w-0 flex-1">
          <div className="font-bold">{p.name} {isMe && <span className="chip bg-[var(--t-soft)] text-[var(--t-ink)]">vos</span>}</div>
          <div className="truncate text-xs font-semibold uppercase tracking-wide text-ink-500">{a?.city} ⇄ {d?.city}</div>
        </div>
        {done ? <span className="chip bg-emerald-50 py-1 text-emerald-700"><Check size={12} /> Comprado</span> : (ida.chosen || vuelta.chosen) ? <span className="chip bg-[var(--t-soft)] py-1 text-[var(--t-ink)]">Elegido</span> : <span className="chip bg-sol-300/40 py-1 text-sol-600">✨ Sugerido</span>}
      </header>

      <div className="space-y-1 px-5 py-3">
        {(['ida', 'vuelta'] as const).map((dir) => {
          const f = dir === 'ida' ? ida.f : vuelta.f;
          return (
            <div key={dir} className="rounded-2xl px-1 py-2">
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="eyebrow">{dir === 'ida' ? 'Ida' : 'Vuelta'}{f ? ` · ${niceDate(f.date)}` : ''}</span>
                {!done && <button onClick={() => onChange(dir)} className="flex items-center gap-1 font-semibold text-ink-500 hover:text-ink-900"><RefreshCw size={12} /> Cambiar</button>}
              </div>
              {loading && !f ? (
                <div className="skeleton h-12" />
              ) : f ? (
                <div>
                  <div className="flex items-center gap-3">
                    <div className="text-center">
                      <div className="text-2xl font-extrabold tabular-nums leading-7">{time(f.departure)}</div>
                      <div className="text-xs font-bold text-ink-500">{f.from}</div>
                    </div>
                    <div className="flex flex-1 items-center gap-1">
                      <span className="flex-1 border-t-2 border-dotted border-ink-300" />
                      <Plane size={14} className="text-[var(--t-from)]" />
                      <span className="flex-1 border-t-2 border-dotted border-ink-300" />
                    </div>
                    <div className="text-center">
                      <div className="text-2xl font-extrabold tabular-nums leading-7">{time(f.arrival)}</div>
                      <div className="text-xs font-bold text-ink-500">{f.to}</div>
                    </div>
                    <div className="ml-2 text-right text-lg font-extrabold tabular-nums">{money(f.price)}</div>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-ink-500">
                    <span className={`font-semibold ${f.stops ? 'text-sol-600' : 'text-emerald-600'}`}>{f.stops ? `${f.stops} escala` : 'Directo'}</span>
                    · {duration(f.durationMin)} · {f.airlines[0]}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-ink-500">No encontramos vuelos para ese día. <button className="font-semibold underline" onClick={() => onChange(dir)}>Probar otro</button></p>
              )}
            </div>
          );
        })}
      </div>

      {/* Talón del pasaje */}
      <div className="relative border-t-2 border-dashed border-ink-100 bg-ink-50/60 px-5 py-4">
        <span className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-canvas" />
        <span className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-canvas" />
        {done ? (
          <div className="flex items-center gap-2">
            <input id={`code-${p.id}`} className="input flex-1 py-2 font-mono uppercase placeholder:font-sans placeholder:normal-case" placeholder="Código de reserva (opcional)" value={code} maxLength={12}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onBlur={() => code !== (p.bookingCode ?? '') && act({ type: 'updateParticipant', id: p.id, patch: { bookingCode: code || undefined } })} />
            <button className="btn-ghost text-sm" onClick={() => act({ type: 'updateParticipant', id: p.id, patch: { status: 'elegido' } })}>Deshacer</button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-auto">
              <div className="text-xs text-ink-500">Ida y vuelta</div>
              <div className="text-lg font-extrabold tabular-nums">{total ? money(total) : '—'}</div>
            </div>
            <button className="btn whitespace-nowrap bg-paper px-3 text-ink-700 shadow-sm hover:bg-emerald-50 hover:text-emerald-700" onClick={markBought} title="Marcar que ya compró">
              <Check size={16} /> Ya compré
            </button>
            <button className="btn-sun whitespace-nowrap" onClick={openBuy} disabled={!ida.f && !vuelta.f}><ShoppingBag size={16} /> Sacar pasaje</button>
          </div>
        )}
      </div>

      <BuyLinks open={buy} onClose={() => setBuy(false)} ida={ida.f} vuelta={vuelta.f} onBought={() => { setBuy(false); markBought(); }} />
    </article>
  );
}

/** Dónde sacar el pasaje: aerolínea oficial primero (ida+vuelta juntos si es la misma), y comparadores. */
function BuyLinks({ open, onClose, ida, vuelta, onBought }: { open: boolean; onClose: () => void; ida?: FlightOption; vuelta?: FlightOption; onBought: () => void }) {
  if (!ida && !vuelta) return null;
  const base = (ida ?? vuelta)!;
  const same = ida && vuelta && ida.airlines[0] === vuelta.airlines[0];
  const legs = same ? [{ f: ida!, returnDate: vuelta!.date, label: 'Ida y vuelta' }] : [ida && { f: ida, label: 'Ida' }, vuelta && { f: vuelta, label: 'Vuelta' }].filter(Boolean) as { f: FlightOption; returnDate?: string; label: string }[];
  const roundTrip = { from: base.from, to: base.to, date: ida?.date ?? base.date, returnDate: vuelta?.date };
  const extras = bookingLinks(roundTrip, []).filter((l) => l.kind !== 'aerolinea');
  return (
    <Modal open={open} onClose={onClose} title="¿Dónde lo saco?">
      <div className="space-y-2">
        {legs.map(({ f, returnDate, label }) => {
          const q = { from: f.from, to: f.to, date: f.date, returnDate };
          const direct = f.bookingUrl ? { url: f.bookingUrl, label: 'la oferta' } : (() => { const l = airlineDirectLink(f.airlines[0], q); return l ? { url: l.url, label: l.label } : { url: googleFlightsUrl(q), label: 'Google Flights' }; })();
          return (
            <a key={label} href={direct.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-2xl bg-[var(--t-soft,#e2f1fc)] p-4 transition hover:brightness-95">
              <AirlineBadge name={f.airlines[0]} logo={f.airlineLogo} />
              <span className="flex-1 text-sm">
                <b className="block">{label}{returnDate ? '' : ` · ${time(f.departure)}`}</b>
                <span className="text-ink-500">en {direct.label}{f.segments[0]?.flightNumber ? ` · vuelo ${f.segments[0].flightNumber}` : ''}</span>
              </span>
              <ExternalLink size={16} className="text-ink-500" />
            </a>
          );
        })}
      </div>
      <p className="eyebrow mb-2 mt-5">O compará en</p>
      <div className="flex flex-wrap gap-2">
        {extras.map((l) => (
          <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="btn-outline py-2 text-xs">{l.label} <ExternalLink size={12} /></a>
        ))}
      </div>
      <p className="mt-4 text-xs text-ink-500">Las low cost cobran aparte el equipaje en bodega. El nombre tiene que coincidir con tu DNI.</p>
      <button className="btn mt-4 w-full bg-emerald-600 py-3 text-white hover:bg-emerald-700" onClick={onBought}><Check size={16} /> Listo, ya lo compré</button>
    </Modal>
  );
}

function ChangeFlight({ p, dir, trip, date, current, onClose, onPick, onOtherDate }: { p: Participant; dir: Dir; trip: TabProps['trip']; date: string; current?: FlightOption; onClose: () => void; onPick: (f: FlightOption) => void; onOtherDate: (d: string) => void }) {
  const [onlyDirect, setOnlyDirect] = useState(false);
  const s = useSearch(dir === 'ida' ? p.origin : trip.destinations[0], dir === 'ida' ? trip.destinations : [p.origin], date);
  const list = (s.data?.options ?? []).filter((f) => !onlyDirect || f.stops === 0);
  return (
    <Modal open onClose={onClose} title={`${dir === 'ida' ? 'Ida' : 'Vuelta'} de ${p.name.split(' ')[0]} · ${niceDate(date)}`} wide>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex gap-1">
          {[-1, 1].map((k) => (
            <button key={k} className="btn-outline px-3 py-1.5 text-xs" onClick={() => onOtherDate(addDays(date, k))}>{k < 0 ? '← Día antes' : 'Día después →'}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="h-4 w-4 accent-[var(--t-from)]" checked={onlyDirect} onChange={(e) => setOnlyDirect(e.target.checked)} /> Sólo directos
        </label>
      </div>
      {s.loading && <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-24" />)}</div>}
      {s.error && <p className="rounded-2xl bg-rose-50 p-3 text-sm text-rose-700">{s.error}</p>}
      <div className="space-y-3">
        {list.map((f) => <FlightCard key={f.id} f={f} selected={current?.id === f.id} onSelect={() => onPick(f)} arrivalTarget={dir === 'ida' ? trip.arrivalTarget : undefined} />)}
        {s.data && !list.length && <p className="text-sm text-ink-500">No hay vuelos con estos filtros.</p>}
      </div>
    </Modal>
  );
}
