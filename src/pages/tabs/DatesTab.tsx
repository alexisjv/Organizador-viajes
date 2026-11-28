import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarX, Crown, Loader2, Plane, Search, ThumbsUp, Users } from 'lucide-react';
import { calKey, dateRange, indexCalendars, isLocal, isWeekend, type DateCombo } from '../../../shared/matching';
import type { CalendarResult, ProviderStatus } from '../../../shared/types';
import { Avatar, Empty, SourceBadge } from '../../components/ui';
import { compactMoney, dayLabel, dayNum, money, monthShort, weekdayShort } from '../../lib/format';
import type { TabProps } from '../TripPage';

export function DatesTab(props: TabProps & { loading: boolean; calendars: CalendarResult[]; deep: boolean; setDeep: (v: boolean) => void; providers: ProviderStatus | null }) {
  const { trip, combos, me, act, selected, setSelected, goTo, loading, calendars, holidays, providers, deep, setDeep } = props;
  const travelers = trip.participants.filter((p) => !isLocal(p, trip));

  if (!trip.participants.length) {
    return <Empty icon={<Users />} title="Primero sumá al grupo">Cuando haya al menos una persona con ciudad de origen, calculamos las mejores fechas.</Empty>;
  }

  const providersUsed = Array.from(new Set(calendars.map((c) => c.provider)));
  const canDeep = providers?.available.some((p) => (p.id === 'serpapi' || p.id === 'duffel') && p.configured) && !providers.available.find((p) => p.id === 'travelpayouts')?.configured;
  const voteCount = (key: string) => trip.votes.find((v) => v.key === key)?.voters ?? [];

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold">Las fechas que más le convienen al grupo</h2>
            <p className="text-sm text-ink-500">Sumamos ida + vuelta de cada persona para cada combinación posible dentro de la ventana.</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {providersUsed.map((p) => <SourceBadge key={p} provider={p} />)}
          </div>
        </div>

        {canDeep && !deep && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-celeste-200 bg-celeste-50 p-3 text-sm">
            <span>El calendario usa estimaciones. ¿Consultar precios reales día por día? Usa ~{travelers.length * 2 * Math.min(31, dateRange(trip.windowStart, trip.windowEnd).length)} búsquedas de tu cuota de SerpApi (se cachean).</span>
            <button className="btn-primary py-2" onClick={() => setDeep(true)}><Search size={15} /> Buscar precios reales</button>
          </div>
        )}

        {loading ? (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-48" />)}
          </div>
        ) : !combos.length ? (
          <Empty icon={<CalendarX />} title="No hay combinaciones posibles">
            Puede que alguien haya marcado como no disponibles todos los días, o que la ventana sea más corta que la cantidad de noches. Probá ampliar las fechas en <b>Gastos y más → Ajustes</b>.
          </Empty>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {combos.slice(0, 4).map((c, i) => (
              <ComboCard key={c.key} c={c} rank={i} trip={trip} selected={selected?.key === c.key} voters={voteCount(c.key)} cheapest={combos[0].groupTotal}
                onSelect={() => setSelected(c.key)}
                onVote={me ? () => act({ type: 'toggleVote', key: c.key, participantId: me.id }) : undefined}
                onFlights={() => { setSelected(c.key); goTo('vuelos'); }}
                holidays={holidays}
                meId={me?.id}
              />
            ))}
          </div>
        )}
      </section>

      {trip.votes.length > 0 && (
        <section className="card p-4">
          <h3 className="mb-2 font-bold">Votación</h3>
          <div className="space-y-2">
            {[...trip.votes].sort((a, b) => b.voters.length - a.voters.length).map((v) => {
              const [a, d] = v.key.split('_');
              return (
                <button key={v.key} onClick={() => setSelected(v.key)} className={`flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-ink-50 ${selected?.key === v.key ? 'bg-celeste-50' : ''}`}>
                  <span className="w-48 shrink-0 text-sm font-semibold">{dayLabel(a)} → {dayLabel(d)}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100">
                    <span className="block h-full rounded-full bg-celeste-500" style={{ width: `${(v.voters.length / Math.max(1, trip.participants.length)) * 100}%` }} />
                  </span>
                  <span className="flex -space-x-1.5">
                    {v.voters.map((id) => { const p = trip.participants.find((x) => x.id === id); return p ? <Avatar key={id} p={p} size={22} ring /> : null; })}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <Heatmap {...props} />
    </div>
  );
}

function ComboCard({ c, rank, trip, selected, voters, cheapest, onSelect, onVote, onFlights, holidays, meId }: { c: DateCombo; rank: number; trip: TabProps['trip']; selected: boolean; voters: string[]; cheapest: number; onSelect: () => void; onVote?: () => void; onFlights: () => void; holidays: Map<string, string>; meId?: string }) {
  const holidayNames = dateRange(c.arrive, c.depart).map((d) => holidays.get(d)).filter(Boolean);
  const diff = c.groupTotal - cheapest;
  return (
    <div onClick={onSelect} className={`card relative flex cursor-pointer flex-col p-4 transition hover:-translate-y-0.5 hover:shadow-lift ${selected ? 'ring-2 ring-celeste-500' : ''}`}>
      {rank === 0 && <span className="chip absolute -top-2.5 left-4 bg-sol-400 text-ink-900 shadow-sm"><Crown size={12} /> Mejor opción</span>}
      <div className="mb-3 flex items-center gap-2">
        <DateTile d={c.arrive} />
        <span className="text-xs text-ink-300">→</span>
        <DateTile d={c.depart} />
        <span className="ml-auto text-right text-xs text-ink-500">{c.nights} noches</span>
      </div>
      <div className="text-2xl font-extrabold tabular-nums">{money(c.groupTotal)}</div>
      <div className="text-xs text-ink-500">
        total del grupo{diff > 0 ? <> · <span className="text-rose-600">+{compactMoney(diff)}</span> vs. la mejor</> : ''}
      </div>
      <div className="mt-3 space-y-1">
        {c.quotes.map((q) => {
          const p = trip.participants.find((x) => x.id === q.participantId)!;
          return (
            <div key={q.participantId} className="flex items-center gap-2 text-sm">
              <Avatar p={p} size={20} />
              <span className="flex-1 truncate">{p.name.split(' ')[0]}</span>
              <span className={`tabular-nums ${q.overBudget ? 'font-semibold text-rose-600' : 'text-ink-700'}`}>{q.local ? '🏠 local' : q.total == null ? 'sin dato' : money(q.total)}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-1">
        {holidayNames.length > 0 && <span className="chip bg-violet-50 text-violet-700" title={holidayNames.join(', ')}>🎉 Feriado</span>}
        {trip.purpose === 'ocio' && <span className="chip bg-ink-50 text-ink-700">{c.weekdaysOff} días hábiles</span>}
        {c.overBudget > 0 && <span className="chip bg-rose-50 text-rose-700"><AlertTriangle size={11} /> {c.overBudget} excede presupuesto</span>}
        {c.missing > 0 && <span className="chip bg-amber-50 text-amber-700">{c.missing} tramos sin precio</span>}
      </div>
      <div className="mt-auto flex gap-2 pt-4">
        {onVote && (
          <button onClick={(e) => { e.stopPropagation(); onVote(); }} className={`btn flex-1 border py-2 ${meId && voters.includes(meId) ? 'border-celeste-500 bg-celeste-50 text-celeste-700' : 'border-ink-100 text-ink-700 hover:bg-ink-50'}`}>
            <ThumbsUp size={14} /> {voters.length || ''}
          </button>
        )}
        <button onClick={(e) => { e.stopPropagation(); onFlights(); }} className="btn-primary flex-[2] py-2"><Plane size={14} /> Vuelos</button>
      </div>
    </div>
  );
}

function DateTile({ d }: { d: string }) {
  return (
    <div className="w-12 overflow-hidden rounded-lg border border-ink-100 text-center">
      <div className="bg-celeste-600 text-[10px] font-bold uppercase text-white">{monthShort(d)}</div>
      <div className="text-lg font-extrabold leading-6">{dayNum(d)}</div>
      <div className="text-[10px] uppercase text-ink-500">{weekdayShort(d)}</div>
    </div>
  );
}

/** Mapa de calor: precio mínimo por día para cada persona (ida y vuelta) + disponibilidad. */
function Heatmap({ trip, me, act, calendars, holidays, selected, setSelected }: TabProps & { calendars: CalendarResult[] }) {
  const days = useMemo(() => dateRange(trip.windowStart, trip.windowEnd), [trip.windowStart, trip.windowEnd]);
  const idx = useMemo(() => indexCalendars(calendars), [calendars]);
  const [hover, setHover] = useState<string | null>(null);

  const price = (from: string[], to: string[], d: string) => {
    let best: number | null = null;
    for (const f of from) for (const t of to) {
      const v = idx.get(calKey(f, t))?.get(d);
      if (v != null && (best == null || v < best)) best = v;
    }
    return best;
  };

  const all = calendars.flatMap((c) => c.days.map((d) => d.price)).filter((x): x is number => x != null).sort((a, b) => a - b);
  const q = (p: number) => {
    if (!all.length) return 0;
    let i = 0;
    while (i < all.length && all[i] < p) i++;
    return i / all.length;
  };
  const color = (p: number | null) => {
    if (p == null) return '#f1f5f9';
    const t = q(p);
    // verde → amarillo → rojo
    const hue = 145 - t * 135;
    return `hsl(${hue} 70% ${88 - t * 18}%)`;
  };
  const inSel = (d: string) => selected && d >= selected.arrive && d <= selected.depart;

  return (
    <section className="card p-4">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="font-bold">Precios día por día</h3>
          <p className="text-sm text-ink-500">
            {me ? <>Tocá tu fila <b>“disponible”</b> para marcar los días que <b>no podés</b>.</> : 'Sumate al viaje para marcar tus días no disponibles.'} Tocá una fecha de ida para elegirla como llegada.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-ink-500">
          barato <span className="h-3 w-24 rounded-full" style={{ background: 'linear-gradient(90deg,hsl(145 70% 88%),hsl(78 70% 79%),hsl(10 70% 70%))' }} /> caro
        </div>
      </div>
      <div className="scrollbar-thin overflow-x-auto">
        <table className="border-separate border-spacing-[3px] text-[11px]">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 min-w-[140px] bg-white" />
              {days.map((d) => (
                <th key={d} className={`min-w-[42px] rounded-md px-0.5 py-1 font-semibold ${holidays.has(d) ? 'bg-violet-100 text-violet-800' : isWeekend(d) ? 'bg-ink-100 text-ink-700' : 'text-ink-500'} ${inSel(d) ? 'outline outline-2 outline-celeste-400' : ''}`} title={holidays.get(d)}>
                  <div className="uppercase">{weekdayShort(d)}</div>
                  <div className="text-sm text-ink-900">{dayNum(d)}</div>
                  {dayNum(d) === 1 || d === days[0] ? <div className="text-[9px] uppercase">{monthShort(d)}</div> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trip.participants.map((p) => {
              const local = isLocal(p, trip);
              const mine = me?.id === p.id;
              return [
                <tr key={p.id + 'a'}>
                  <td className="sticky left-0 z-10 bg-white pr-2 pt-2">
                    <span className="flex items-center gap-1.5 font-semibold text-ink-900"><Avatar p={p} size={20} /> {p.name.split(' ')[0]} <span className="font-normal text-ink-300">· disponible</span></span>
                  </td>
                  {days.map((d) => {
                    const no = p.unavailable.includes(d);
                    return (
                      <td key={d} className="pt-2">
                        <button
                          disabled={!mine}
                          onClick={() => act({ type: 'updateParticipant', id: p.id, patch: { unavailable: no ? p.unavailable.filter((x) => x !== d) : [...p.unavailable, d] } })}
                          className={`h-6 w-full rounded-md text-[11px] font-bold transition ${no ? 'bg-rose-500 text-white' : 'bg-emerald-100 text-emerald-700'} ${mine ? 'cursor-pointer hover:ring-2 hover:ring-celeste-300' : 'cursor-default'}`}
                          title={no ? 'No puede' : 'Puede'}
                        >
                          {no ? '✕' : '✓'}
                        </button>
                      </td>
                    );
                  })}
                </tr>,
                ...(['ida', 'vuelta'] as const).map((dir) => (
                  <tr key={p.id + dir}>
                    <td className="sticky left-0 z-10 bg-white pl-7 pr-2 text-ink-500">{dir === 'ida' ? '✈️ ida' : '↩️ vuelta'}</td>
                    {days.map((d) => {
                      const v = local ? 0 : dir === 'ida' ? price([p.origin], trip.destinations, d) : price(trip.destinations, [p.origin], d);
                      const k = `${p.id}${dir}${d}`;
                      return (
                        <td key={d}>
                          <button
                            onMouseEnter={() => setHover(k)}
                            onMouseLeave={() => setHover(null)}
                            onClick={() => {
                              if (dir !== 'ida') return;
                              const depart = new Date(Date.parse(d + 'T12:00:00Z') + trip.nights * 86_400_000).toISOString().slice(0, 10);
                              setSelected(`${d}_${depart}`);
                            }}
                            className={`h-7 w-full rounded-md font-semibold tabular-nums text-ink-900 transition ${dir === 'ida' ? 'hover:ring-2 hover:ring-celeste-400' : 'cursor-default'} ${hover === k ? 'scale-110' : ''}`}
                            style={{ background: local ? '#ecfeff' : color(v) }}
                            title={local ? 'Vive en el destino' : v == null ? 'Sin datos' : `${dayLabel(d)} · ${money(v)}`}
                          >
                            {local ? '🏠' : v == null ? '·' : compactMoney(v).replace('$', '')}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                )),
              ];
            })}
          </tbody>
        </table>
      </div>
      {calendars.some((c) => c.note) && <p className="mt-2 text-xs text-ink-500">{Array.from(new Set(calendars.map((c) => c.note).filter(Boolean))).join(' · ')}</p>}
      {calendars.length === 0 && <p className="mt-2 flex items-center gap-2 text-xs text-ink-500"><Loader2 size={12} className="animate-spin" /> Cargando precios…</p>}
    </section>
  );
}
