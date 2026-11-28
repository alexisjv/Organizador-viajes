import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, CalendarRange, ChevronDown, Clock, Loader2, Sparkles, Users, Wand2 } from 'lucide-react';
import { airportByIata, airportLabel } from '../../../shared/airports';
import { addDays, isLocal } from '../../../shared/matching';
import { syncPick } from '../../../shared/sync';
import type { FlightOption, Participant, SearchResult } from '../../../shared/types';
import { FlightCard } from '../../components/FlightCard';
import { Avatar, Empty, SourceBadge } from '../../components/ui';
import { duration, longDay, minutesOfDay, money, time } from '../../lib/format';
import { useSearch } from '../../lib/useData';
import type { TabProps } from '../TripPage';

type Dir = 'ida' | 'vuelta';
const SYNC_LEVELS = [
  { label: 'Lo más barato', value: 0 },
  { label: 'Equilibrado', value: 12_000 },
  { label: 'Llegar juntos', value: 45_000 },
];

export function FlightsTab({ trip, act, me, selected, setSelected, goTo }: TabProps) {
  const [results, setResults] = useState<Record<string, SearchResult | null>>({});
  const [syncLevel, setSyncLevel] = useState(1);
  const [onlyDirect, setOnlyDirect] = useState(false);
  const travelers = trip.participants.filter((p) => !isLocal(p, trip));

  const onData = useCallback((k: string, r: SearchResult | null) => setResults((s) => (s[k] === r ? s : { ...s, [k]: r })), []);

  const filt = useCallback((l: FlightOption[]) => (onlyDirect ? l.filter((f) => f.stops === 0) : l), [onlyDirect]);
  const suggestion = useMemo(() => {
    const w = SYNC_LEVELS[syncLevel].value;
    const ida = syncPick(travelers.map((p) => filt(results[`${p.id}ida`]?.options ?? []).slice(0, 25)), 'arrival', w, trip.arrivalTarget);
    const vuelta = syncPick(travelers.map((p) => filt(results[`${p.id}vuelta`]?.options ?? []).slice(0, 25)), 'departure', w);
    const map = new Map<string, { ida?: FlightOption; vuelta?: FlightOption }>();
    travelers.forEach((p, i) => map.set(p.id, { ida: ida.picks[i], vuelta: vuelta.picks[i] }));
    return { map, ida, vuelta };
  }, [results, syncLevel, travelers, trip.arrivalTarget, filt]);

  if (!trip.participants.length) return <Empty icon={<Users />} title="Todavía no hay viajeros">Sumá gente al grupo para buscar sus vuelos.</Empty>;
  if (!selected) {
    return (
      <Empty icon={<CalendarRange />} title="Primero elijamos fechas">
        <button className="btn-primary mt-3" onClick={() => goTo('fechas')}>Ver fechas sugeridas</button>
      </Empty>
    );
  }

  const applyAll = async () => {
    if (!confirm('Esto marca el vuelo sugerido como "elegido" para cada persona que todavía no compró. ¿Seguimos?')) return;
    for (const p of travelers) {
      if (p.status === 'comprado') continue;
      const s = suggestion.map.get(p.id);
      if (s?.ida) await act({ type: 'chooseFlight', participantId: p.id, direction: 'ida', flight: s.ida });
      if (s?.vuelta) await act({ type: 'chooseFlight', participantId: p.id, direction: 'vuelta', flight: s.vuelta });
    }
  };

  return (
    <div className="space-y-5">
      {/* Selector de fechas */}
      <div className="card flex flex-wrap items-center gap-4 p-4">
        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2 sm:w-auto sm:gap-3">
          <div className="min-w-0">
            <label className="label">Llegada</label>
            <input type="date" className="input min-w-0 py-2" value={selected.arrive} min={trip.windowStart} max={trip.windowEnd}
              onChange={(e) => e.target.value && setSelected(`${e.target.value}_${e.target.value >= selected.depart ? addDays(e.target.value, trip.nights) : selected.depart}`)} />
          </div>
          <ArrowRight className="mt-5 text-ink-300" size={18} />
          <div className="min-w-0">
            <label className="label">Regreso</label>
            <input type="date" className="input min-w-0 py-2" value={selected.depart} min={addDays(selected.arrive, 1)}
              onChange={(e) => e.target.value && setSelected(`${selected.arrive}_${e.target.value}`)} />
          </div>
        </div>
        <div className="hidden flex-1 sm:block" />
        <div>
          <label className="label">Prioridad</label>
          <div className="flex rounded-xl bg-ink-100 p-1">
            {SYNC_LEVELS.map((l, i) => (
              <button key={l.label} onClick={() => setSyncLevel(i)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${syncLevel === i ? 'bg-white text-celeste-700 shadow-sm' : 'text-ink-500'}`}>{l.label}</button>
            ))}
          </div>
        </div>
        <label className="mt-5 flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="h-4 w-4 accent-celeste-600" checked={onlyDirect} onChange={(e) => setOnlyDirect(e.target.checked)} /> Sólo directos
        </label>
      </div>

      {/* Sincronía de llegadas */}
      {travelers.length > 1 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Timeline title="Llegadas" subtitle={longDay(selected.arrive)} people={travelers} trip={trip} getFlight={(p) => p.chosen?.ida?.date === selected.arrive ? p.chosen.ida : suggestion.map.get(p.id)?.ida} mode="arrival" target={trip.arrivalTarget} />
          <Timeline title="Regresos" subtitle={longDay(selected.depart)} people={travelers} trip={trip} getFlight={(p) => p.chosen?.vuelta?.date === selected.depart ? p.chosen.vuelta : suggestion.map.get(p.id)?.vuelta} mode="departure" />
        </div>
      )}

      {travelers.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-ink-900 to-celeste-900 p-4 text-white">
          <div className="flex items-center gap-3">
            <Sparkles className="text-sol-300" />
            <div>
              <div className="font-semibold">Combinación sugerida: {money(suggestion.ida.total + suggestion.vuelta.total)} para todo el grupo</div>
              <div className="text-sm text-white/70">
                Llegan con {duration(suggestion.ida.spreadMin)} de diferencia · salen con {duration(suggestion.vuelta.spreadMin)} de diferencia
              </div>
            </div>
          </div>
          <button className="btn-sun" onClick={applyAll}><Wand2 size={16} /> Elegir sugeridos para todos</button>
        </div>
      )}

      {trip.participants.map((p) => (
        <PersonFlights key={p.id} p={p} isMe={me?.id === p.id} trip={trip} arrive={selected.arrive} depart={selected.depart} onData={onData} filt={filt}
          suggested={suggestion.map.get(p.id)}
          choose={(dir, f) => act({ type: 'chooseFlight', participantId: p.id, direction: dir, flight: f })}
        />
      ))}
    </div>
  );
}

function PersonFlights({ p, isMe, trip, arrive, depart, onData, choose, suggested, filt }: { p: Participant; isMe: boolean; trip: TabProps['trip']; arrive: string; depart: string; onData: (k: string, r: SearchResult | null) => void; choose: (d: Dir, f: FlightOption | null) => void; suggested?: { ida?: FlightOption; vuelta?: FlightOption }; filt: (l: FlightOption[]) => FlightOption[] }) {
  const local = isLocal(p, trip);
  const ida = useSearch(local ? null : p.origin, trip.destinations, arrive);
  const vuelta = useSearch(local ? null : trip.destinations[0], [p.origin], depart);
  const [open, setOpen] = useState(isMe || trip.participants.length <= 3);

  useEffect(() => onData(`${p.id}ida`, ida.data), [ida.data, p.id, onData]);
  useEffect(() => onData(`${p.id}vuelta`, vuelta.data), [vuelta.data, p.id, onData]);

  const a = airportByIata(p.origin);
  const cheapestIda = ida.data?.options[0]?.price;
  const cheapestVuelta = vuelta.data?.options[0]?.price;

  return (
    <section className={`card overflow-hidden ${isMe ? 'ring-2 ring-celeste-200' : ''}`}>
      <button className="flex w-full items-center gap-3 p-4 text-left" onClick={() => setOpen((o) => !o)}>
        <Avatar p={p} size={40} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{p.name} {isMe && <span className="chip ml-1 bg-celeste-50 text-celeste-700">vos</span>}</div>
          <div className="text-sm text-ink-500">{local ? 'Vive en el destino, no necesita vuelo 🏠' : `${a?.city} ⇄ ${trip.destinations.map(airportLabel).join(' / ')}`}</div>
        </div>
        {!local && (
          <div className="hidden text-right sm:block">
            <div className="text-xs text-ink-500">desde</div>
            <div className="font-bold tabular-nums">{cheapestIda != null && cheapestVuelta != null ? money(cheapestIda + cheapestVuelta) : '…'}</div>
          </div>
        )}
        {!local && <ChevronDown className={`text-ink-300 transition ${open ? 'rotate-180' : ''}`} />}
      </button>
      {open && !local && (
        <div className="grid gap-4 border-t border-ink-100 bg-ink-50/50 p-4 lg:grid-cols-2">
          <FlightList title={`Ida · ${longDay(arrive)}`} state={ida} list={filt(ida.data?.options ?? [])} chosen={p.chosen?.ida} suggested={suggested?.ida} onChoose={(f) => choose('ida', f)} arrivalTarget={trip.arrivalTarget} />
          <FlightList title={`Vuelta · ${longDay(depart)}`} state={vuelta} list={filt(vuelta.data?.options ?? [])} chosen={p.chosen?.vuelta} suggested={suggested?.vuelta} onChoose={(f) => choose('vuelta', f)} />
        </div>
      )}
    </section>
  );
}

function FlightList({ title, state, list, chosen, suggested, onChoose, arrivalTarget }: { title: string; state: ReturnType<typeof useSearch>; list: FlightOption[]; chosen?: FlightOption; suggested?: FlightOption; onChoose: (f: FlightOption | null) => void; arrivalTarget?: string }) {
  const [more, setMore] = useState(false);
  const shown = more ? list : list.slice(0, 4);
  const cheapest = list.length ? Math.min(...list.map((f) => f.price)) : 0;
  const fastest = list.length ? Math.min(...list.map((f) => f.durationMin)) : 0;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h4 className="text-sm font-bold first-letter:uppercase">{title}</h4>
        <span className="flex items-center gap-1.5">
          {state.data && <SourceBadge provider={state.data.provider} />}
          {state.data?.priceLevel && <span className={`chip ${state.data.priceLevel === 'low' ? 'bg-emerald-50 text-emerald-700' : state.data.priceLevel === 'high' ? 'bg-rose-50 text-rose-700' : 'bg-ink-100 text-ink-700'}`}>Precio {state.data.priceLevel === 'low' ? 'bajo' : state.data.priceLevel === 'high' ? 'alto' : 'normal'}</span>}
        </span>
      </div>
      {state.loading && (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => <div key={i} className="skeleton h-24" />)}
          <p className="flex items-center gap-2 text-xs text-ink-500"><Loader2 size={12} className="animate-spin" /> Consultando vuelos…</p>
        </div>
      )}
      {state.error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>}
      {state.data && !list.length && <p className="rounded-xl bg-white p-4 text-sm text-ink-500">No encontramos vuelos para ese día con estos filtros. Probá otra fecha.</p>}
      <div className="space-y-3">
        {shown.map((f) => {
          const isChosen = chosen?.id === f.id || (chosen && chosen.departure === f.departure && chosen.airlines[0] === f.airlines[0] && chosen.price === f.price);
          const tag = suggested?.id === f.id ? '✨ Sugerido' : f.price === cheapest && list.findIndex((x) => x.price === cheapest) === list.indexOf(f) ? 'Más barato' : f.durationMin === fastest && list.findIndex((x) => x.durationMin === fastest) === list.indexOf(f) ? 'Más rápido' : undefined;
          return <FlightCard key={f.id} f={f} selected={!!isChosen} highlight={tag} arrivalTarget={arrivalTarget} onSelect={() => onChoose(isChosen ? null : f)} />;
        })}
      </div>
      {list.length > 4 && (
        <button className="btn-ghost mt-2 w-full" onClick={() => setMore((m) => !m)}>
          {more ? 'Ver menos' : `Ver ${list.length - 4} opciones más`}
        </button>
      )}
      {state.data?.note && <p className="mt-2 text-xs text-ink-500">{state.data.note}</p>}
      {state.data?.sourceUrl && <a className="mt-1 inline-block text-xs font-semibold text-celeste-700 hover:underline" href={state.data.sourceUrl} target="_blank" rel="noopener noreferrer">Ver esta búsqueda en Google Flights ↗</a>}
    </div>
  );
}

function Timeline({ title, subtitle, people, getFlight, mode, target }: { title: string; subtitle: string; people: Participant[]; trip: TabProps['trip']; getFlight: (p: Participant) => FlightOption | undefined; mode: 'arrival' | 'departure'; target?: string }) {
  const rows = people.map((p) => ({ p, f: getFlight(p) }));
  const flights = rows.map((r) => r.f).filter(Boolean) as FlightOption[];
  const minH = Math.max(0, Math.floor(Math.min(...flights.map((f) => minutesOfDay(f.departure)), 24 * 60) / 60) - 1);
  const targetMin = target && mode === 'arrival' ? +target.slice(0, 2) * 60 + +target.slice(3, 5) : 0;
  const maxH = Math.min(24, Math.ceil(Math.max(targetMin, ...flights.map((f) => (f.arrival.slice(0, 10) > f.departure.slice(0, 10) ? 24 * 60 : minutesOfDay(f.arrival)))) / 60) + 1);
  const span = Math.max(1, maxH - minH) * 60;
  const pos = (m: number) => `${((m - minH * 60) / span) * 100}%`;
  const ks = flights.map((f) => minutesOfDay(mode === 'arrival' ? f.arrival : f.departure));
  const spread = ks.length > 1 ? Math.max(...ks) - Math.min(...ks) : 0;

  return (
    <div className="card p-4">
      <div className="mb-5 flex items-start justify-between">
        <div>
          <h3 className="flex items-center gap-2 font-bold"><Clock size={16} className="text-celeste-600" /> {title}</h3>
          <p className="text-xs text-ink-500 first-letter:uppercase">{subtitle}</p>
        </div>
        {flights.length > 1 && (
          <span className={`chip ${spread <= 90 ? 'bg-emerald-50 text-emerald-700' : spread <= 240 ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'}`}>
            {mode === 'arrival' ? 'Llegan' : 'Salen'} con {duration(spread)} de diferencia
          </span>
        )}
      </div>
      {!flights.length ? (
        <p className="text-sm text-ink-500">Cargando vuelos…</p>
      ) : (
        <div className="relative">
          <div className="relative ml-24 h-5 text-[10px] text-ink-300">
            {Array.from({ length: maxH - minH + 1 }, (_, i) => minH + i).filter((h) => h % 2 === 0).map((h) => (
              <span key={h} className="absolute -translate-x-1/2" style={{ left: pos(h * 60) }}>{String(h).padStart(2, '0')}h</span>
            ))}
          </div>
          {target && mode === 'arrival' && (
            <div className="pointer-events-none absolute bottom-0 top-5 ml-24 w-[calc(100%-6rem)]">
              <div className="absolute bottom-0 top-0 border-l-2 border-dashed border-rose-400" style={{ left: pos(+target.slice(0, 2) * 60 + +target.slice(3, 5)) }}>
                <span className="absolute -top-4 right-1 whitespace-nowrap rounded bg-white px-1 text-[10px] font-bold text-rose-500">límite {target}</span>
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            {rows.map(({ p, f }) => (
              <div key={p.id} className="flex items-center gap-2">
                <span className="flex w-[5.5rem] shrink-0 items-center gap-1.5 truncate text-xs font-semibold"><Avatar p={p} size={18} /> {p.name.split(' ')[0]}</span>
                <div className="relative h-6 flex-1 rounded-md bg-ink-50">
                  {f && (() => {
                    const s = minutesOfDay(f.departure);
                    const e = f.arrival.slice(0, 10) > f.departure.slice(0, 10) ? 24 * 60 : minutesOfDay(f.arrival);
                    return (
                      <div className="absolute top-0.5 flex h-5 items-center justify-between rounded px-1.5 text-[10px] font-bold text-white shadow-sm" style={{ left: pos(s), width: `calc(${pos(e)} - ${pos(s)})`, background: p.color, minWidth: 40 }} title={`${f.airlines[0]} ${time(f.departure)}–${time(f.arrival)}`}>
                        {e - s >= 150 && <span>{time(f.departure)}</span>}
                        <span className="ml-auto">{time(mode === 'arrival' ? f.arrival : f.departure)}</span>
                      </div>
                    );
                  })()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
