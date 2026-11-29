import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { guide, type GuideTab } from '../../../shared/guide';
import { isLocal } from '../../../shared/matching';
import { checkinState, nowInArgentina, transferGroups, weatherLabel } from '../../../shared/travel';
import type { FlightOption } from '../../../shared/types';
import { STANDALONE } from '../../lib/env';
import { summaryText } from '../../lib/exporters';
import { compactMoney, dayLabel, duration } from '../../lib/format';
import { useWeather } from '../../lib/useData';
import type { TabProps } from '../TripPage';
import { useTripDates } from './TravelTab';

type Go = (tab: GuideTab, section?: string) => void;

interface Tile {
  emoji: string;
  label: string;
  status: string;
  hot?: boolean; // algo para hacer ya
  done?: boolean;
  onClick?: () => void;
  href?: string;
}

export function HubTab({ trip, me, selected, combos, goTo, onInvite, onJoin }: TabProps & { onInvite: () => void; onJoin: () => void }) {
  const go = goTo as Go;
  const [now, setNow] = useState(nowInArgentina);
  useEffect(() => {
    const id = setInterval(() => setNow(nowInArgentina()), 60_000);
    return () => clearInterval(id);
  }, []);
  const { start, end } = useTripDates(trip, selected);
  const { data: weather } = useWeather(trip.destinations[0], start, end);
  const g = useMemo(() => guide(trip, me?.id, now, combos.length > 0 || !!selected), [trip, me?.id, now, combos.length, selected]);

  const travelers = trip.participants.filter((p) => !isLocal(p, trip));
  const bought = travelers.filter((p) => p.status === 'comprado').length;
  const myFlights = me ? ([me.chosen?.ida, me.chosen?.vuelta].filter(Boolean) as FlightOption[]) : [];
  const nextCheckin = myFlights.map((f) => ({ f, s: checkinState(f, now) })).find((x) => x.s.state !== 'cerrado');
  const shared = transferGroups(trip, 'ida').filter((x) => x.people.length > 1).reduce((a, x) => a + x.people.length, 0);
  const myPacked = me ? trip.packing.filter((i) => i.doneBy.includes(me.id)).length : 0;
  const totalSpent = trip.expenses.reduce((a, e) => a + e.amount, 0);
  const tasksDone = trip.checklist.filter((c) => c.done).length;
  const wx = weather?.days[0];

  const sections: { title: string; tiles: Tile[] }[] = [
    {
      title: 'Organizar',
      tiles: [
        { emoji: '👥', label: 'Quiénes van', status: `${trip.participants.length} ${trip.participants.length === 1 ? 'persona' : 'personas'}`, done: trip.participants.length >= 2, onClick: () => go('grupo') },
        { emoji: '📣', label: 'Invitar', status: 'Link por WhatsApp', onClick: onInvite },
        { emoji: '🗓️', label: 'Fechas', status: selected ? `${dayLabel(selected.arrive)} → ${dayLabel(selected.depart)}` : 'A definir', done: trip.votes.length > 0, onClick: () => go('fechas') },
        { emoji: '🙅', label: 'Días que no puedo', status: me?.unavailable.length ? `${me.unavailable.length} marcados` : 'Marcalos', onClick: () => go('fechas', 'disponibilidad') },
        { emoji: '🎫', label: 'Pasajes', status: travelers.length ? `${bought} de ${travelers.length} comprados` : 'Sin viajeros', done: travelers.length > 0 && bought === travelers.length, hot: !!me && !isLocal(me, trip) && me.status !== 'comprado' && trip.votes.length > 0, onClick: () => go('pasajes') },
      ],
    },
    {
      title: 'Para viajar',
      tiles: [
        { emoji: '✅', label: 'Check-in', status: !nextCheckin ? (myFlights.length ? 'Hecho' : 'Cuando tengas vuelo') : nextCheckin.s.state === 'abierto' ? '¡Abierto ahora!' : nextCheckin.s.minutesToOpen < 2880 ? `Abre en ${duration(nextCheckin.s.minutesToOpen)}` : `Abre el ${dayLabel(nextCheckin.s.opensAt.slice(0, 10))}`, hot: nextCheckin?.s.state === 'abierto', onClick: () => go('viaje', 'checkin') },
        { emoji: '🚕', label: 'Llegadas y traslados', status: shared ? `${shared} pueden compartir` : 'Quién llega cuándo', onClick: () => go('viaje', 'llegadas') },
        { emoji: '🏠', label: 'Alojamiento', status: trip.lodging?.name ?? 'Cargar dirección', done: !!trip.lodging, onClick: () => go('viaje', 'alojamiento') },
        { emoji: wx ? weatherLabel(wx.code).emoji : '🌤️', label: 'Clima', status: wx ? `${Math.round(wx.max ?? 0)}° / ${Math.round(wx.min ?? 0)}°` : 'Pronóstico', onClick: () => go('viaje', 'clima') },
        { emoji: '📅', label: 'Agenda', status: trip.activities.length ? `${trip.activities.length} ${trip.activities.length === 1 ? 'actividad' : 'actividades'}` : 'Sumar actividades', onClick: () => go('viaje', 'agenda') },
        { emoji: '🧳', label: 'Qué llevar', status: trip.packing.length ? `Tu valija: ${Math.round((myPacked / trip.packing.length) * 100)}%` : 'Lista según el clima', done: trip.packing.length > 0 && myPacked === trip.packing.length, onClick: () => go('viaje', 'valija') },
      ],
    },
    {
      title: 'Cuentas y más',
      tiles: [
        { emoji: '💸', label: 'Gastos', status: totalSpent ? `${compactMoney(totalSpent)} en total` : 'Quién le debe a quién', onClick: () => go('mas', 'gastos') },
        { emoji: '📝', label: 'Tareas', status: `${tasksDone} de ${trip.checklist.length}`, done: trip.checklist.length > 0 && tasksDone === trip.checklist.length, onClick: () => go('mas', 'tareas') },
        ...(!STANDALONE
          ? [
              { emoji: '⏰', label: 'Recordatorios', status: 'Al calendario', onClick: () => go('mas', 'calendario') },
              { emoji: '💬', label: 'Resumen', status: 'Mandar al grupo', href: `https://wa.me/?text=${encodeURIComponent(summaryText(trip, `${location.origin}/t/${trip.id}`))}` },
            ]
          : []),
        { emoji: '⚙️', label: 'Ajustes', status: 'Destino y fechas', onClick: () => go('mas', 'ajustes') },
      ],
    },
  ];

  const nextIdx = g.steps.findIndex((s) => !s.done);

  return (
    <div className="space-y-7">
      {/* PRÓXIMO PASO */}
      <section className="card relative overflow-hidden p-5 text-white sm:p-7" style={{ background: 'linear-gradient(135deg, var(--t-from), var(--t-to))' }}>
        <div className="pointer-events-none absolute -bottom-10 -right-6 text-[8rem] leading-none opacity-25 animate-fly" aria-hidden>{g.next.emoji}</div>
        <div className="relative flex items-start gap-4">
          <ProgressRing value={g.progress} />
          <div className="min-w-0 flex-1">
            <p className="eyebrow !text-white/80">Tu próximo paso</p>
            <h2 key={g.next.key} className="mt-0.5 animate-pop text-2xl font-extrabold leading-tight sm:text-3xl">{g.next.title}</h2>
            <p className="mt-1 max-w-lg text-sm text-white/90 sm:text-base">{g.next.text}</p>
            <button
              className="btn mt-4 bg-white px-5 py-3 text-base font-bold shadow-lift hover:bg-white/90"
              style={{ color: 'var(--t-ink-l)' }}
              onClick={() => (g.next.action === 'invite' ? onInvite() : g.next.action === 'join' ? onJoin() : go(g.next.tab, g.next.section))}
            >
              {g.next.cta} <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </section>

      {/* EL CAMINO DEL VIAJE */}
      <section>
        <h3 className="eyebrow mb-3 px-1">El camino del viaje</h3>
        <ol className="scrollbar-thin -mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-2">
          {g.steps.map((s, i) => {
            const current = i === nextIdx;
            return (
              <li key={s.id} className="snap-start">
                <button onClick={() => go(s.tab, s.section)} className={`tap flex w-32 flex-col items-start gap-2 rounded-3xl p-3 text-left sm:w-36 ${current ? 'bg-paper shadow-card ring-2 ring-[var(--t-from)]' : 'bg-paper/70'}`}>
                  <span className={`grid h-8 w-8 place-items-center rounded-full text-sm font-extrabold ${s.done ? 'bg-emerald-500 text-white' : current ? 'text-white' : 'bg-ink-100 text-ink-500'}`} style={current && !s.done ? { background: 'var(--t-from)' } : undefined}>
                    {s.done ? <Check size={16} strokeWidth={3} /> : i + 1}
                  </span>
                  <span className={`text-sm font-bold leading-tight ${s.done ? 'text-ink-500' : ''}`}>{s.label}</span>
                  <span className={`text-[11px] font-semibold ${s.done ? 'text-emerald-600' : current ? 'text-[var(--t-ink)]' : 'text-ink-300'}`}>{s.done ? 'Listo' : current ? 'Ahora' : 'Después'}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {/* ACCESOS DIRECTOS */}
      {sections.map((sec) => (
        <section key={sec.title}>
          <h3 className="eyebrow mb-3 px-1">{sec.title}</h3>
          <div className="stagger grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {sec.tiles.map((t) => {
              const inner = (
                <>
                  <span className="flex w-full items-start justify-between">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--t-soft)] text-2xl transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6">{t.emoji}</span>
                    {t.hot ? <span className="relative mt-1 flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sol-400 opacity-75" /><span className="relative inline-flex h-3 w-3 rounded-full bg-sol-500" /></span> : t.done ? <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-500 text-white"><Check size={12} strokeWidth={3} /></span> : null}
                  </span>
                  <span className="mt-2 block text-sm font-bold leading-tight">{t.label}</span>
                  <span className={`block truncate text-xs ${t.hot ? 'font-bold text-sol-600' : 'text-ink-500'}`}>{t.status}</span>
                </>
              );
              const cls = `group card tap flex min-h-[7.5rem] flex-col items-start p-3.5 text-left max-sm:odd:last:col-span-2 ${t.hot ? 'ring-2 ring-sol-400' : ''}`;
              return t.href ? (
                <a key={t.label} href={t.href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>
              ) : (
                <button key={t.label} onClick={t.onClick} className={cls}>{inner}</button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function ProgressRing({ value }: { value: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid h-16 w-16 shrink-0 place-items-center" title={`${value}% del viaje organizado`}>
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" stroke="rgb(255 255 255 / .25)" strokeWidth="6" />
        <circle cx="32" cy="32" r={r} fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)' }} />
      </svg>
      <span className="text-sm font-extrabold tabular-nums">{value}%</span>
    </div>
  );
}
