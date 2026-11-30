import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarHeart, Check, ChevronLeft, Home, Loader2, Luggage, Share2, Ticket, Users, Wallet } from 'lucide-react';
import { nanoid } from 'nanoid';
import { airportByIata } from '../../shared/airports';
import { findBestCombos, isLocal, overrideCalendars, type DateCombo } from '../../shared/matching';
import type { Participant, Trip } from '../../shared/types';
import type { TripAction } from '../../shared/actions';
import { AirportSelect, Avatar, CopyButton, Modal } from '../components/ui';
import { dayLabel } from '../lib/format';
import { navigate } from '../lib/router';
import { STANDALONE } from '../lib/env';
import { Landscape, regionOf, THEMES, themeVars } from '../lib/theme';
import { legsFor, useGroupCalendars, useHolidays, useProviders, useVerified } from '../lib/useData';
import { forgetTrip, getMe, rememberTrip, setMe, useTrip } from '../lib/useTrip';
import { GroupTab } from './tabs/GroupTab';
import { DatesTab } from './tabs/DatesTab';
import { TicketsTab } from './tabs/TicketsTab';
import { ExtrasTab } from './tabs/ExtrasTab';
import { TravelTab } from './tabs/TravelTab';
import { HubTab } from './tabs/HubTab';
import { ThemeToggle } from '../components/ThemeToggle';
import { Clouds } from '../lib/theme';

export type Act = (a: TripAction) => Promise<void>;
export interface TabProps {
  trip: Trip;
  act: Act;
  me: Participant | undefined;
  combos: DateCombo[];
  selected: DateCombo | undefined;
  setSelected: (key: string) => void;
  holidays: Map<string, string>;
  goTo: (t: TabId, section?: string) => void;
}

const STEPS = [
  { id: 'grupo', n: 1, label: 'Quiénes van', short: 'Grupo', icon: Users },
  { id: 'fechas', n: 2, label: 'Cuándo', short: 'Fechas', icon: CalendarHeart },
  { id: 'pasajes', n: 3, label: 'Pasajes', short: 'Pasajes', icon: Ticket },
  { id: 'viaje', n: 4, label: 'El viaje', short: 'Viaje', icon: Luggage },
] as const;
export type TabId = (typeof STEPS)[number]['id'] | 'inicio' | 'mas';
const ALL: TabId[] = ['inicio', 'grupo', 'fechas', 'pasajes', 'viaje', 'mas'];

export function TripPage({ id }: { id: string }) {
  const { trip, error, act, restored } = useTrip(id);
  const [meId, setMeId] = useState<string | null>(() => getMe(id));
  const [tab, setTab] = useState<TabId>(() => {
    const h = location.hash.slice(1) as TabId;
    return ALL.includes(h) ? h : 'inicio';
  });
  const [joinOpen, setJoinOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(() => new URLSearchParams(location.search).has('nuevo'));
  const [verifyKeys, setVerifyKeys] = useState<string[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const providers = useProviders();

  useEffect(() => { if (trip) rememberTrip(trip); }, [trip?.id, trip?.name]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!STANDALONE) history.replaceState(null, '', `/t/${id}#${tab}`); }, [tab, id]);
  useEffect(() => {
    const on = () => { const h = location.hash.slice(1) as TabId; if (ALL.includes(h)) setTab(h); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // Ir a una pantalla y, si se indica, a una sección puntual (la resalta un momento).
  const pendingSection = useRef<string | null>(null);
  const go = (t: TabId, section?: string) => {
    pendingSection.current = section ?? null;
    setTab(t);
    if (!section) {
      // En Inicio, arriba de todo; en el resto, directo al contenido (salteando la portada).
      const main = document.querySelector('main');
      window.scrollTo({ top: t === 'inicio' || !main ? 0 : Math.max(0, main.getBoundingClientRect().top + window.scrollY - 12), behavior: 'smooth' });
    }
  };
  useEffect(() => {
    const sec = pendingSection.current;
    if (!sec) return;
    pendingSection.current = null;
    const t = setTimeout(() => {
      window.dispatchEvent(new CustomEvent('rc:focus', { detail: sec }));
      const el = document.getElementById(`sec-${sec}`);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.classList.remove('flash');
      void el.offsetWidth;
      el.classList.add('flash');
    }, 120);
    return () => clearTimeout(t);
  }, [tab]);

  const me = trip?.participants.find((p) => p.id === meId);
  useEffect(() => {
    if (trip && !me && !shareOpen) setJoinOpen(true);
  }, [trip?.id, me, shareOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const emptyTrip = useMemo<Trip>(() => ({ id, name: '', emoji: '', purpose: 'ocio', destinationProvince: '', destinations: [], windowStart: '2000-01-01', windowEnd: '2000-01-01', nights: 1, flexibleNights: 0, participants: [], votes: [], expenses: [], checklist: [], activities: [], packing: [], createdAt: '', updatedAt: '' }), [id]);
  const t = trip ?? emptyTrip;
  const holidays = useHolidays(t.windowStart, t.windowEnd);
  const cal = useGroupCalendars(t, false);
  const ver = useVerified(t, verifyKeys);
  const cals = useMemo(() => overrideCalendars(cal.cals, ver.cals), [cal.cals, ver.cals]);
  const holidaySet = useMemo(() => new Set(holidays.keys()), [holidays]);
  const combos = useMemo(() => (trip ? findBestCombos(trip, cals, { holidays: holidaySet, limit: 40 }) : []), [trip, cals, holidaySet]);

  // Fechas elegidas: las tocadas a mano, o las más votadas, o las más baratas.
  const mostVoted = useMemo(() => [...t.votes].sort((a, b) => b.voters.length - a.voters.length)[0]?.key, [t.votes]);
  const selected = useMemo(() => {
    const key = selectedKey ?? mostVoted ?? combos[0]?.key;
    if (!key) return undefined;
    const found = combos.find((c) => c.key === key);
    if (found) return found;
    const [arrive, depart] = key.split('_');
    return findBestCombos({ ...t, windowStart: arrive, windowEnd: depart, nights: 0, flexibleNights: 60 }, cals, { holidays: holidaySet, limit: 100_000 }).find((c) => c.key === key);
  }, [selectedKey, mostVoted, combos, t, cals, holidaySet]);

  // ¿Los precios de una combinación son reales (búsqueda en vivo o caché real) o estimados?
  const baseReal = cal.cals.length > 0 && cal.cals.every((c) => c.provider !== 'demo');
  const isReal = (c: DateCombo) =>
    baseReal ||
    c.quotes.every((q) => {
      if (q.local) return true;
      const p = t.participants.find((x) => x.id === q.participantId)!;
      return t.destinations.some((d) => ver.real.has(`${p.origin}-${d}-${c.arrive}`)) && ver.real.has(`${t.destinations[0]}-${p.origin}-${c.depart}`);
    });
  const liveAvailable = !!providers?.available.some((p) => p.realtime && p.configured);
  const verify = {
    canVerify: liveAvailable && !baseReal,
    loading: ver.loading,
    isReal,
    cost: (keys: string[]) => legsFor(t, keys).filter((l) => !l.to.every((to) => ver.real.has(`${l.from}-${to}-${l.date}`))).length,
    run: (keys: string[]) => setVerifyKeys((prev) => Array.from(new Set([...prev, ...keys]))),
  };

  if (error && !trip) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <div className="mb-3 text-5xl">🧭</div>
        <h1 className="text-2xl font-bold">No encontramos ese viaje</h1>
        <p className="mt-2 text-ink-500">Puede que el link esté mal, o que el servidor lo haya perdido al reiniciarse. Si alguien del grupo lo abrió antes en su celular, cuando lo vuelva a abrir se recupera solo.</p>
        <button className="btn-primary mt-6" onClick={() => { forgetTrip(id); navigate('/'); }}>Quitarlo de mis viajes e ir al inicio</button>
      </div>
    );
  }
  if (!trip) {
    return <div className="grid min-h-screen place-items-center"><Loader2 className="animate-spin text-celeste-600" size={32} /></div>;
  }

  const region = regionOf(trip.destinationProvince);
  const theme = THEMES[region];
  const dest = airportByIata(trip.destinations[0]);
  const shareUrl = `${location.origin}/t/${trip.id}`;
  const travelers = trip.participants.filter((p) => !isLocal(p, trip));
  const ready = travelers.filter((p) => p.status === 'comprado').length;
  const status: Record<string, string> = {
    grupo: trip.participants.length ? `${trip.participants.length} ${trip.participants.length === 1 ? 'persona' : 'personas'}` : 'Sumá gente',
    fechas: selected ? `${dayLabel(selected.arrive)} → ${dayLabel(selected.depart)}` : 'A definir',
    pasajes: travelers.length ? `${ready} de ${travelers.length} listos` : '—',
    viaje: trip.lodging ? trip.lodging.name : 'Alojamiento, agenda, valija',
  };
  const done: Record<string, boolean> = {
    grupo: trip.participants.length >= 2,
    fechas: trip.votes.length > 0,
    pasajes: travelers.length > 0 && ready === travelers.length,
    viaje: false,
  };
  const props: TabProps = { trip, act, me, combos, selected, setSelected: setSelectedKey, holidays, goTo: go };

  return (
    <div className="themed min-h-screen pb-28 md:pb-12" style={themeVars(theme)}>
      {/* PORTADA DEL DESTINO */}
      <header className="relative overflow-hidden text-white" style={{ background: `linear-gradient(135deg, ${theme.from}, ${theme.to})` }}>
        <Clouds />
        <Landscape region={region} className="pointer-events-none absolute inset-x-0 bottom-0 h-20 w-full sm:h-24" />
        <div className="relative mx-auto max-w-5xl px-4 pb-12 pt-4 sm:px-6 sm:pb-16">
          <div className="flex items-center justify-between">
            <button className="btn -ml-3 px-3 text-white/85 hover:bg-white/15" onClick={() => navigate('/')} aria-label="Volver al inicio">
              <ChevronLeft size={18} /> <span className="font-display font-extrabold">Rumbo Común</span>
            </button>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <button className="btn bg-white px-4 py-2 font-bold hover:bg-white/90" style={{ color: theme.ink }} onClick={() => setShareOpen(true)}>
                <Share2 size={16} /> Invitar
              </button>
              {me ? (
                <button onClick={() => { setMe(trip.id, null); setMeId(null); setJoinOpen(true); }} title={`Sos ${me.name}. Tocá para cambiar.`}>
                  <Avatar p={me} size={38} ring />
                </button>
              ) : (
                <button className="btn-sun px-4 py-2" onClick={() => setJoinOpen(true)}>Sumarme</button>
              )}
            </div>
          </div>
          <div className="mt-6 flex items-end gap-4 sm:mt-8">
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-3xl bg-white/20 text-4xl backdrop-blur sm:h-20 sm:w-20 sm:text-5xl">{trip.emoji}</span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white/80">{trip.purpose === 'trabajo' ? 'Viaje de trabajo' : 'Viaje'} a {dest?.city}</p>
              <h1 className="text-3xl font-extrabold leading-tight [text-wrap:balance] sm:text-5xl">{trip.name}</h1>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <div className="flex -space-x-2">
              {trip.participants.slice(0, 6).map((p) => <Avatar key={p.id} p={p} size={30} ring />)}
              {trip.participants.length > 6 && <span className="grid h-[30px] w-[30px] place-items-center rounded-full bg-white/25 text-xs font-bold ring-2 ring-paper">+{trip.participants.length - 6}</span>}
            </div>
            <span className="text-sm text-white/85">{trip.nights} noches · entre el {dayLabel(trip.windowStart)} y el {dayLabel(trip.windowEnd)}</span>
          </div>
        </div>
      </header>

      {/* PASOS (escritorio): una ruta con un avión que vuela hasta el paso actual */}
      <nav className="relative z-10 mx-auto -mt-7 hidden max-w-5xl px-6 md:block">
        <div className="card relative flex items-stretch gap-1 p-1.5">
          <button onClick={() => go('inicio')} className={`flex flex-col items-center justify-center gap-1 rounded-[1.25rem] px-4 text-xs font-bold transition ${tab === 'inicio' ? 'bg-[var(--t-soft)] text-[var(--t-ink)]' : 'text-ink-500 hover:bg-ink-50'}`}>
            <Home size={20} /> Inicio
          </button>
          <div className="relative flex flex-1 items-stretch gap-1">
          <div className="pointer-events-none absolute left-[10%] right-[16%] top-[1.05rem] border-t-2 border-dashed border-ink-100" aria-hidden />
          {STEPS.some((s) => s.id === tab) && <span className="pointer-events-none absolute top-[0.35rem] text-lg transition-[left] duration-700 ease-out" style={{ left: `calc(${(STEPS.findIndex((s) => s.id === tab) / STEPS.length) * 100 + 4}%)` }} aria-hidden>✈️</span>}
          {STEPS.map((s) => {
            const on = tab === s.id;
            return (
              <button key={s.id} onClick={() => go(s.id)} className={`relative flex flex-1 items-center gap-3 rounded-[1.25rem] px-3 pb-3 pt-6 text-left transition ${on ? 'bg-[var(--t-soft)]' : 'hover:bg-ink-50'}`}>
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-extrabold transition ${done[s.id] ? 'bg-emerald-500 text-white' : on ? 'scale-110 text-white shadow-lift' : 'bg-ink-100 text-ink-500'}`} style={on && !done[s.id] ? { background: theme.from } : undefined}>
                  {done[s.id] ? <Check size={18} /> : <s.icon size={17} />}
                </span>
                <span className="min-w-0">
                  <span className={`block font-bold ${on ? 'text-[var(--t-ink)]' : 'text-ink-700'}`}>{s.label}</span>
                  <span className="block truncate text-xs text-ink-500">{status[s.id]}</span>
                </span>
              </button>
            );
          })}
          </div>
          <button onClick={() => go('mas')} className={`flex flex-col items-center justify-center gap-1 rounded-[1.25rem] px-4 text-xs font-bold transition ${tab === 'mas' ? 'bg-[var(--t-soft)] text-[var(--t-ink)]' : 'text-ink-500 hover:bg-ink-50'}`}>
            <Wallet size={20} /> Gastos y más
          </button>
        </div>
      </nav>

      <main className="mx-auto mt-6 max-w-5xl px-4 sm:px-6 md:mt-8">
        {(STANDALONE || providers?.active === 'demo') && (
          <p className="mb-5 rounded-2xl bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900">
            {STANDALONE
              ? '👀 Vista previa: precios estimados y el viaje se guarda sólo en este dispositivo. Los links para sacar pasajes son reales.'
              : '👀 Modo demo: precios estimados. Configurá una clave de SerpApi o Travelpayouts para ver vuelos reales. Los links de compra son reales.'}
          </p>
        )}
        {tab !== 'inicio' && (
          <button onClick={() => go('inicio')} className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ink-500 transition hover:text-ink-900">
            <ChevronLeft size={16} /> Inicio del viaje
          </button>
        )}
        {restored && (
          <p className="mb-4 animate-pop rounded-2xl bg-emerald-50 px-4 py-2.5 text-[13px] font-semibold text-emerald-800">✓ Recuperamos el viaje con la copia guardada en este dispositivo.</p>
        )}
        <div key={tab} className="animate-pop">
          {tab === 'inicio' && <HubTab {...props} onInvite={() => setShareOpen(true)} onJoin={() => setJoinOpen(true)} />}
          {tab === 'grupo' && <GroupTab {...props} onJoin={() => setJoinOpen(true)} onInvite={() => setShareOpen(true)} />}
          {tab === 'fechas' && <DatesTab {...props} loading={cal.loading} calendars={cals} verify={verify} />}
          {tab === 'pasajes' && <TicketsTab {...props} />}
          {tab === 'viaje' && <TravelTab {...props} />}
          {tab === 'mas' && <ExtrasTab {...props} />}
        </div>
      </main>

      {/* PASOS (celular) */}
      <nav className="fixed inset-x-0 bottom-0 z-[900] border-t border-ink-100 bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-5">
          {[{ id: 'inicio' as const, n: 0, label: 'Inicio', short: 'Inicio', icon: Home }, ...STEPS].map((s) => {
            const on = tab === s.id;
            return (
              <button key={s.id} onClick={() => go(s.id)} className="relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-bold" style={{ color: on ? theme.from : 'rgb(var(--c-ink-500))' }}>
                <span className="relative">
                  <s.icon size={22} strokeWidth={on ? 2.4 : 2} />
                  {s.id !== 'inicio' && done[s.id] && <span className="absolute -right-1.5 -top-1 grid h-3.5 w-3.5 place-items-center rounded-full bg-emerald-500 text-white"><Check size={9} strokeWidth={4} /></span>}
                </span>
                {s.short}
                {on && <span className="absolute top-0 h-0.5 w-8 rounded-full" style={{ background: theme.from }} />}
              </button>
            );
          })}
        </div>
      </nav>

      <JoinModal
        open={joinOpen}
        trip={trip}
        onClose={() => setJoinOpen(false)}
        onPick={(pid) => { setMe(trip.id, pid); setMeId(pid); setJoinOpen(false); }}
        onCreate={async (name, origin) => {
          const pid = nanoid(8);
          await act({ type: 'addParticipant', participant: { id: pid, name, origin } });
          setMe(trip.id, pid);
          setMeId(pid);
          setJoinOpen(false);
        }}
      />

      <Modal open={shareOpen} onClose={() => setShareOpen(false)} title="Invitá al grupo">
        {STANDALONE ? (
          <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">En la vista previa el viaje vive sólo en tu celular, así que el link no les sirve a otros. Para probar, agregá a tus compañeros a mano en <b>Quiénes van → Agregar</b>.</p>
        ) : (
          <>
            <p className="text-sm text-ink-500">Cada uno abre el link, pone su nombre y desde dónde sale. No hace falta crear cuenta.</p>
            <a className="btn mt-4 w-full bg-[#25d366] py-3 text-base text-white hover:brightness-95" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${trip.emoji} ¡Sumate a "${trip.name}"! Poné desde dónde salís y vemos qué fechas y vuelos nos convienen a todos: ${shareUrl}`)}`}>
              Mandar por WhatsApp
            </a>
            <div className="mt-2 flex gap-2">
              <input readOnly className="input font-mono text-xs" value={shareUrl} onFocus={(e) => e.target.select()} aria-label="Link del viaje" />
              <CopyButton text={shareUrl} />
            </div>
          </>
        )}
        {!me && <button className="btn-primary mt-4 w-full" onClick={() => { setShareOpen(false); setJoinOpen(true); }}>Primero, sumarme yo</button>}
      </Modal>
    </div>
  );
}

function JoinModal({ open, trip, onClose, onPick, onCreate }: { open: boolean; trip: Trip; onClose: () => void; onPick: (id: string) => void; onCreate: (name: string, origin: string) => Promise<void> }) {
  const [name, setName] = useState('');
  // Si el viaje se armó desde el asistente, ya sabemos desde dónde sale.
  const [origin, setOrigin] = useState(() => {
    try {
      const o = sessionStorage.getItem('rc:pending-origin') ?? '';
      sessionStorage.removeItem('rc:pending-origin');
      return o;
    } catch {
      return '';
    }
  });
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title={`¡Hola! ¿Quién sos?`}>
      {trip.participants.length > 0 && (
        <>
          <div className="mb-5 flex flex-wrap gap-2">
            {trip.participants.map((p) => (
              <button key={p.id} onClick={() => onPick(p.id)} className="flex items-center gap-2 rounded-full bg-ink-100/70 py-1 pl-1 pr-3.5 text-sm font-semibold transition hover:bg-celeste-100">
                <Avatar p={p} size={28} /> {p.name}
              </button>
            ))}
          </div>
          <p className="eyebrow mb-2">¿No estás? Sumate</p>
        </>
      )}
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim() || !origin) return;
          setBusy(true);
          await onCreate(name.trim(), origin);
          setBusy(false);
          setName('');
          setOrigin('');
        }}
      >
        <input id="join-name" className="input py-3" placeholder="Tu nombre" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        <AirportSelect value={origin} onChange={setOrigin} placeholder="¿Desde qué ciudad salís?" />
        {origin && isLocal({ origin } as Participant, trip) && <p className="text-sm text-emerald-700">¡Vivís en el destino! No vas a necesitar vuelo 🙌</p>}
        <button className="btn-primary w-full py-3" disabled={!name.trim() || !origin || busy}>
          {busy && <Loader2 className="animate-spin" size={16} />} Sumarme al viaje
        </button>
      </form>
    </Modal>
  );
}
