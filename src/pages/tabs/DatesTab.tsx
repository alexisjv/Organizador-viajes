import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BadgeCheck, CalendarX2, ChevronDown, Loader2, Search, ThumbsUp } from 'lucide-react';
import { calKey, dateRange, indexCalendars, isLocal, isWeekend, type DateCombo } from '../../../shared/matching';
import type { CalendarResult } from '../../../shared/types';
import { Avatar } from '../../components/ui';
import { compactMoney, dayNum, money, monthShort } from '../../lib/format';
import type { TabProps } from '../TripPage';

const wd = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('es-AR', { weekday: 'long' });
const wdShort = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '');

export interface Verify {
  canVerify: boolean;
  loading: boolean;
  isReal: (c: DateCombo) => boolean;
  cost: (keys: string[]) => number;
  run: (keys: string[]) => void;
}

export function DatesTab(props: TabProps & { loading: boolean; calendars: CalendarResult[]; verify: Verify }) {
  const { trip, combos, me, act, selected, setSelected, goTo, loading, holidays, verify } = props;
  const [showAll, setShowAll] = useState(false);

  if (!trip.participants.length) {
    return (
      <Empty emoji="👥" title="Primero, ¿quiénes van?">
        <button className="btn-primary mt-4" onClick={() => goTo('grupo')}>Sumar al grupo</button>
      </Empty>
    );
  }

  const voters = (key: string) => trip.votes.find((v) => v.key === key)?.voters ?? [];
  const others = combos.filter((c) => c.key !== selected?.key).slice(0, showAll ? 8 : 3);
  const best = combos[0];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold">¿Cuándo viajamos?</h2>
        <p className="text-ink-500">Comparamos los vuelos de todos, día por día, y buscamos las fechas que le salen más baratas al grupo.</p>
      </div>

      {loading ? (
        <div className="skeleton h-80 rounded-3xl" />
      ) : !selected ? (
        <Empty emoji="🗓️" title="No hay fechas posibles">
          Puede que alguien no pueda ningún día, o que la ventana sea más corta que el viaje. Cambiá las fechas en <b>Más → Ajustes</b>.
        </Empty>
      ) : (
        <Recommendation c={selected} isBest={selected.key === best?.key} verify={verify} topKeys={[selected.key, ...combos.filter((c) => c.key !== selected.key).slice(0, 2).map((c) => c.key)]} trip={trip} voters={voters(selected.key)} meId={me?.id} holidays={holidays}
          onVote={me ? () => act({ type: 'toggleVote', key: selected.key, participantId: me.id }) : undefined}
          onNext={() => goTo('pasajes')} diff={best ? selected.groupTotal - best.groupTotal : 0} />
      )}

      {!loading && others.length > 0 && (
        <section>
          <h3 className="eyebrow mb-2 px-1">Otras opciones</h3>
          <ul className="card divide-y divide-ink-100 overflow-hidden">
            {others.map((c) => {
              const v = voters(c.key);
              const diff = c.groupTotal - (best?.groupTotal ?? 0);
              return (
                <li key={c.key}>
                  <button onClick={() => { setSelected(c.key); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-ink-50">
                    <span className="flex-1">
                      <span className="block font-bold capitalize">{wdShort(c.arrive)} {dayNum(c.arrive)} → {wdShort(c.depart)} {dayNum(c.depart)} {monthShort(c.depart)}</span>
                      <span className="text-sm text-ink-500">{c.nights} noches{c.includesHoliday ? ' · 🎉 con feriado' : ''}{c.overBudget ? ` · ⚠️ ${c.overBudget} se pasa del tope` : ''}</span>
                    </span>
                    {v.length > 0 && <span className="chip bg-[var(--t-soft)] text-[var(--t-ink)]"><ThumbsUp size={11} /> {v.length}</span>}
                    <span className="text-right">
                      <span className="flex items-center justify-end gap-1 font-bold tabular-nums">{verify.isReal(c) && <BadgeCheck size={14} className="text-emerald-600" />}{compactMoney(c.groupTotal)}</span>
                      <span className={`text-xs ${diff > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{diff > 0 ? `+${compactMoney(diff)}` : 'la más barata'}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {!showAll && combos.length > 4 && <button className="btn-ghost mt-1 w-full" onClick={() => setShowAll(true)}>Ver más opciones</button>}
        </section>
      )}

      {me && <Availability {...props} />}
      <PriceTable {...props} />
    </div>
  );
}

function Recommendation({ c, isBest, trip, voters, meId, holidays, onVote, onNext, diff, verify, topKeys }: { c: DateCombo; isBest: boolean; trip: TabProps['trip']; voters: string[]; meId?: string; holidays: Map<string, string>; onVote?: () => void; onNext: () => void; diff: number; verify: Verify; topKeys: string[] }) {
  const real = verify.isReal(c);
  const cost = verify.cost(topKeys);
  const max = Math.max(1, ...c.quotes.map((q) => q.total ?? 0));
  const voted = meId && voters.includes(meId);
  const people = c.quotes.filter((q) => !q.local).length || 1;
  const holiday = dateRange(c.arrive, c.depart).map((d) => holidays.get(d)).find(Boolean);
  return (
    <section className="card overflow-hidden">
      <div className="p-5 sm:p-6" style={{ background: 'linear-gradient(160deg, var(--t-soft), rgb(var(--c-ink-paper)) 70%)' }}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="chip bg-paper text-[var(--t-ink)] shadow-sm">{isBest ? '⭐ La más conveniente' : diff > 0 ? `Elegida · +${compactMoney(diff)} vs. la más barata` : 'Elegida'}</span>
          {holiday && <span className="chip bg-violet-100 text-violet-800">🎉 {holiday}</span>}
          {real ? <span className="chip bg-emerald-50 text-emerald-700"><BadgeCheck size={12} /> Precios reales</span> : <span className="chip bg-amber-50 text-amber-800">Precios estimados</span>}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <BigDate label="Llegan" d={c.arrive} />
          <div className="flex flex-col items-center text-ink-500">
            <span className="text-xs font-semibold">{c.nights} noches</span>
            <ArrowRight size={20} />
          </div>
          <BigDate label="Vuelven" d={c.depart} />
          <div className="ml-auto text-right">
            <div className="text-3xl font-extrabold tabular-nums sm:text-4xl">{money(c.groupTotal)}</div>
            <div className="text-sm text-ink-500">todo el grupo · ≈ {money(Math.round(c.groupTotal / people))} c/u</div>
          </div>
        </div>
      </div>

      <div className="space-y-2.5 px-5 py-4 sm:px-6">
        {c.quotes.map((q) => {
          const p = trip.participants.find((x) => x.id === q.participantId)!;
          return (
            <div key={q.participantId} className="flex items-center gap-3">
              <Avatar p={p} size={28} />
              <span className="w-20 shrink-0 truncate text-sm font-semibold sm:w-28">{p.name.split(' ')[0]}</span>
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                {!q.local && q.total != null && <div className="h-full rounded-full" style={{ width: `${Math.max(6, (q.total / max) * 100)}%`, background: q.overBudget ? '#e11d48' : p.color }} />}
              </div>
              <span className={`w-24 shrink-0 text-right text-sm font-bold tabular-nums ${q.overBudget ? 'text-rose-600' : ''}`}>
                {q.local ? '🏠 local' : q.total == null ? 'sin dato' : money(q.total)}
              </span>
            </div>
          );
        })}
      </div>

      {verify.canVerify && (!real || cost > 0) && (
        <div className="flex flex-wrap items-center gap-3 border-t border-ink-100 bg-amber-50/60 px-5 py-3 sm:px-6">
          <p className="flex-1 text-sm text-amber-900">
            {real ? 'Confirmá también las otras opciones para compararlas bien.' : 'Para elegir rápido estimamos los precios. Confirmá las 3 mejores opciones con precios reales de Google Flights.'}
          </p>
          <button className="btn bg-paper py-2 text-ink-900 shadow-sm" onClick={() => verify.run(topKeys)} disabled={verify.loading}>
            {verify.loading ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />} Confirmar precios
            <span className="text-xs font-normal text-ink-500">({cost} búsq.)</span>
          </button>
        </div>
      )}

      <div className="flex gap-2 border-t border-ink-100 p-4 sm:px-6">
        {onVote && (
          <button onClick={onVote} className={`btn py-3 ${voted ? 'bg-[var(--t-soft)] text-[var(--t-ink)]' : 'bg-ink-100/70 text-ink-700'}`}>
            <ThumbsUp size={16} /> {voted ? 'Me sirve' : '¿Te sirve?'}
            {voters.length > 0 && <span className="flex -space-x-1.5">{voters.slice(0, 4).map((id) => { const p = trip.participants.find((x) => x.id === id); return p ? <Avatar key={id} p={p} size={20} ring /> : null; })}</span>}
          </button>
        )}
        <button onClick={onNext} className="btn-primary flex-1 py-3">Ver vuelos <ArrowRight size={16} /></button>
      </div>
    </section>
  );
}

function BigDate({ label, d }: { label: string; d: string }) {
  return (
    <div>
      <div className="eyebrow mb-1">{label}</div>
      <div className="w-[5.5rem] overflow-hidden rounded-2xl bg-paper text-center shadow-card">
        <div className="py-0.5 text-[11px] font-bold uppercase text-white" style={{ background: 'var(--t-from)' }}>{monthShort(d)}</div>
        <div className="text-3xl font-extrabold leading-10">{dayNum(d)}</div>
        <div className="pb-1 text-xs font-semibold capitalize text-ink-500">{wd(d)}</div>
      </div>
    </div>
  );
}

/** Calendario simple para que cada uno marque los días que no puede. */
function Availability({ trip, me, act, holidays }: TabProps) {
  const [open, setOpen] = useState((me?.unavailable.length ?? 0) > 0);
  useEffect(() => {
    const on = (e: Event) => (e as CustomEvent).detail === 'disponibilidad' && setOpen(true);
    window.addEventListener('rc:focus', on);
    return () => window.removeEventListener('rc:focus', on);
  }, []);
  const days = dateRange(trip.windowStart, trip.windowEnd);
  const lead = (new Date(days[0] + 'T12:00:00').getDay() + 6) % 7; // lunes primero
  if (!me) return null;
  return (
    <section id="sec-disponibilidad" className="card scroll-mt-6 p-5">
      <button className="flex w-full items-center justify-between text-left" onClick={() => setOpen((o) => !o)}>
        <span className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-rose-50 text-rose-600"><CalendarX2 size={20} /></span>
          <span>
            <span className="block font-bold">¿Hay días que no podés?</span>
            <span className="text-sm text-ink-500">{me.unavailable.length ? `Marcaste ${me.unavailable.length} ${me.unavailable.length === 1 ? 'día' : 'días'}` : 'Tocalos y los descartamos'}</span>
          </span>
        </span>
        <ChevronDown className={`text-ink-300 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mt-4">
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x, i) => <span key={i} className="text-xs font-bold text-ink-500">{x}</span>)}
            {Array.from({ length: lead }, (_, i) => <span key={`e${i}`} />)}
            {days.map((d) => {
              const no = me.unavailable.includes(d);
              return (
                <button key={d} title={holidays.get(d)}
                  onClick={() => act({ type: 'updateParticipant', id: me.id, patch: { unavailable: no ? me.unavailable.filter((x) => x !== d) : [...me.unavailable, d] } })}
                  className={`relative aspect-square rounded-xl text-sm font-bold transition ${no ? 'bg-rose-500 text-white line-through' : isWeekend(d) ? 'bg-ink-100 text-ink-700 hover:bg-ink-300/50' : 'bg-ink-50 text-ink-900 hover:bg-ink-100'}`}>
                  {dayNum(d)}
                  {dayNum(d) === 1 && <span className="absolute inset-x-0 -top-0.5 text-[8px] uppercase opacity-70">{monthShort(d)}</span>}
                  {holidays.has(d) && <span className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-violet-500" />}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-ink-500"><span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-violet-500 align-middle" /> feriado</p>
        </div>
      )}
    </section>
  );
}

/** Detalle para curiosos: precio mínimo por día de cada persona. */
function PriceTable({ trip, calendars, selected, setSelected }: TabProps & { calendars: CalendarResult[] }) {
  const [open, setOpen] = useState(false);
  const days = useMemo(() => dateRange(trip.windowStart, trip.windowEnd), [trip.windowStart, trip.windowEnd]);
  const idx = useMemo(() => indexCalendars(calendars), [calendars]);
  const all = useMemo(() => calendars.flatMap((c) => c.days.map((d) => d.price)).filter((x): x is number => x != null).sort((a, b) => a - b), [calendars]);
  const travelers = trip.participants.filter((p) => !isLocal(p, trip));
  if (!travelers.length) return null;

  const price = (from: string[], to: string[], d: string) => {
    let best: number | null = null;
    for (const f of from) for (const t of to) {
      const v = idx.get(calKey(f, t))?.get(d);
      if (v != null && (best == null || v < best)) best = v;
    }
    return best;
  };
  const tone = (p: number | null) => {
    if (p == null || !all.length) return 'bg-ink-50 text-ink-300';
    const r = all.findIndex((x) => x >= p) / all.length;
    return r < 0.33 ? 'bg-emerald-100 text-emerald-800' : r < 0.66 ? 'bg-amber-50 text-amber-800' : 'bg-rose-100 text-rose-800';
  };
  const inSel = (d: string) => selected && d >= selected.arrive && d <= selected.depart;

  return (
    <section className="card p-5">
      <button className="flex w-full items-center justify-between text-left" onClick={() => setOpen((o) => !o)}>
        <span>
          <span className="block font-bold">Precios día por día</span>
          <span className="text-sm text-ink-500">Para ver de dónde sale la recomendación</span>
        </span>
        <ChevronDown className={`text-ink-300 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="scrollbar-thin mt-4 overflow-x-auto">
          <table className="border-separate border-spacing-1 text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-paper" />
                {days.map((d) => (
                  <th key={d} className={`min-w-[44px] rounded-lg py-1 font-semibold ${inSel(d) ? 'bg-[var(--t-soft)] text-[var(--t-ink)]' : 'text-ink-500'}`}>
                    <div className="capitalize">{wdShort(d)}</div>
                    <div className="text-sm text-ink-900">{dayNum(d)}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {travelers.flatMap((p) => (['ida', 'vuelta'] as const).map((dir) => (
                <tr key={p.id + dir}>
                  <td className="sticky left-0 z-10 whitespace-nowrap bg-paper pr-2 font-semibold">
                    {dir === 'ida' ? <span className="flex items-center gap-1.5"><Avatar p={p} size={18} /> {p.name.split(' ')[0]} ida</span> : <span className="pl-6 text-ink-500">vuelta</span>}
                  </td>
                  {days.map((d) => {
                    const v = dir === 'ida' ? price([p.origin], trip.destinations, d) : price(trip.destinations, [p.origin], d);
                    return (
                      <td key={d}>
                        <button
                          className={`h-7 w-full rounded-lg font-bold tabular-nums ${tone(v)}`}
                          onClick={() => dir === 'ida' && setSelected(`${d}_${new Date(Date.parse(d + 'T12:00:00Z') + trip.nights * 86_400_000).toISOString().slice(0, 10)}`)}
                          title={v == null ? 'Sin datos' : money(v)}
                        >
                          {v == null ? '·' : compactMoney(v).replace('$', '')}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              )))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-500">Tocá un día de ida para probar esa fecha de llegada.</p>
        </div>
      )}
    </section>
  );
}

export function Empty({ emoji, title, children }: { emoji: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="card px-6 py-12 text-center">
      <div className="mb-3 text-5xl">{emoji}</div>
      <h3 className="text-xl font-bold">{title}</h3>
      <div className="mx-auto mt-1 max-w-sm text-ink-500">{children}</div>
    </div>
  );
}
