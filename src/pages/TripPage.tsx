import { useEffect, useMemo, useState } from 'react';
import { CalendarRange, ChevronLeft, Info, ListChecks, Loader2, Plane, Share2, Ticket, Users, Wifi, WifiOff } from 'lucide-react';
import { nanoid } from 'nanoid';
import { airportLabel } from '../../shared/airports';
import { findBestCombos, isLocal, type DateCombo } from '../../shared/matching';
import type { Participant, Trip } from '../../shared/types';
import { AirportSelect, Avatar, CopyButton, Modal } from '../components/ui';
import { dayLabel, money } from '../lib/format';
import { navigate } from '../lib/router';
import { useGroupCalendars, useHolidays, useProviders } from '../lib/useData';
import { getMe, rememberTrip, setMe, useTrip } from '../lib/useTrip';
import { GroupTab } from './tabs/GroupTab';
import { DatesTab } from './tabs/DatesTab';
import { FlightsTab } from './tabs/FlightsTab';
import { BuyTab } from './tabs/BuyTab';
import { ExtrasTab } from './tabs/ExtrasTab';
import type { TripAction } from '../../shared/actions';
import { STANDALONE } from '../lib/env';

export type Act = (a: TripAction) => Promise<void>;
export interface TabProps {
  trip: Trip;
  act: Act;
  me: Participant | undefined;
  combos: DateCombo[];
  selected: DateCombo | undefined;
  setSelected: (key: string) => void;
  holidays: Map<string, string>;
  goTo: (t: TabId) => void;
}

const TABS = [
  { id: 'grupo', label: 'Grupo', icon: Users },
  { id: 'fechas', label: 'Fechas', icon: CalendarRange },
  { id: 'vuelos', label: 'Vuelos', icon: Plane },
  { id: 'compra', label: 'Pasajes', icon: Ticket },
  { id: 'extras', label: 'Gastos y más', icon: ListChecks },
] as const;
export type TabId = (typeof TABS)[number]['id'];

export function TripPage({ id }: { id: string }) {
  const { trip, error, live, act } = useTrip(id);
  const [meId, setMeId] = useState<string | null>(() => getMe(id));
  const [tab, setTab] = useState<TabId>(() => (location.hash.slice(1) as TabId) || 'grupo');
  const [joinOpen, setJoinOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(() => new URLSearchParams(location.search).has('nuevo'));
  const [deep, setDeep] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const providers = useProviders();

  useEffect(() => { if (trip) rememberTrip(trip); }, [trip?.id, trip?.name]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!STANDALONE) history.replaceState(null, '', `/t/${id}#${tab}`); }, [tab, id]);
  useEffect(() => {
    const on = () => { const h = location.hash.slice(1) as TabId; if (TABS.some((x) => x.id === h)) setTab(h); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const me = trip?.participants.find((p) => p.id === meId);
  useEffect(() => {
    if (trip && !me && !shareOpen) setJoinOpen(true);
  }, [trip?.id, me, shareOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const emptyTrip = useMemo<Trip>(() => ({ id, name: '', emoji: '', purpose: 'ocio', destinationProvince: '', destinations: [], windowStart: '2000-01-01', windowEnd: '2000-01-01', nights: 1, flexibleNights: 0, participants: [], votes: [], expenses: [], checklist: [], createdAt: '', updatedAt: '' }), [id]);
  const t = trip ?? emptyTrip;
  const holidays = useHolidays(t.windowStart, t.windowEnd);
  const cal = useGroupCalendars(t, deep);
  const combos = useMemo(() => (trip ? findBestCombos(trip, cal.cals, { holidays: new Set(holidays.keys()), limit: 40 }) : []), [trip, cal.cals, holidays]);

  // Fechas seleccionadas: la elegida a mano, o la más votada, o la más barata.
  const mostVoted = useMemo(() => [...t.votes].sort((a, b) => b.voters.length - a.voters.length)[0]?.key, [t.votes]);
  const selected = useMemo(() => {
    const key = selectedKey ?? mostVoted ?? combos[0]?.key;
    if (!key) return undefined;
    return combos.find((c) => c.key === key) ?? (() => {
      const [arrive, depart] = key.split('_');
      return findBestCombos({ ...t, windowStart: arrive, windowEnd: depart, nights: 0, flexibleNights: 60 }, cal.cals, { holidays: new Set(holidays.keys()), limit: 100_000 }).find((c) => c.key === key);
    })();
  }, [selectedKey, mostVoted, combos, t, cal.cals, holidays]);

  if (error && !trip) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <div className="mb-3 text-5xl">🧭</div>
        <h1 className="text-2xl font-bold">No encontramos ese viaje</h1>
        <p className="mt-2 text-ink-500">Revisá el link o creá uno nuevo.</p>
        <button className="btn-primary mt-6" onClick={() => navigate('/')}>Ir al inicio</button>
      </div>
    );
  }
  if (!trip) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Loader2 className="animate-spin text-celeste-600" size={32} />
      </div>
    );
  }

  const shareUrl = `${location.origin}/t/${trip.id}`;
  const bought = trip.participants.filter((p) => p.status === 'comprado').length;
  const props: TabProps = { trip, act, me, combos, selected, setSelected: setSelectedKey, holidays, goTo: setTab };

  return (
    <div className="min-h-screen pb-24 md:pb-10">
      {/* HEADER */}
      <header className="relative overflow-hidden bg-gradient-to-br from-celeste-800 via-celeste-700 to-celeste-500 text-white">
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-sol-400/25 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-4 pb-6 pt-4 sm:px-6">
          <div className="mb-4 flex items-center justify-between">
            <button className="btn -ml-2 px-2 text-white/80 hover:bg-white/10 hover:text-white" onClick={() => navigate('/')}>
              <ChevronLeft size={18} /> <span className="font-display font-extrabold">🧭 Rumbo Común</span>
            </button>
            <div className="flex items-center gap-2">
              <span className={`hidden items-center gap-1 text-xs sm:flex ${live ? 'text-emerald-200' : 'text-white/50'}`} title={live ? 'Sincronizado en vivo' : 'Sin conexión en vivo'}>
                {live ? <Wifi size={14} /> : <WifiOff size={14} />} {live ? 'En vivo' : 'Offline'}
              </span>
              <button className="btn bg-white/15 px-3 py-2 text-white backdrop-blur hover:bg-white/25" onClick={() => setShareOpen(true)}>
                <Share2 size={16} /> Invitar
              </button>
              {me ? (
                <button onClick={() => { setMe(trip.id, null); setMeId(null); setJoinOpen(true); }} title={`Sos ${me.name}. Tocá para cambiar.`}>
                  <Avatar p={me} size={36} ring />
                </button>
              ) : (
                <button className="btn-sun px-3 py-2" onClick={() => setJoinOpen(true)}>Sumarme</button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="mb-1 flex items-center gap-2 text-sm text-celeste-100">
                <span className="chip bg-white/15">{trip.purpose === 'trabajo' ? '💼 Trabajo' : '🌴 Ocio'}</span>
                {trip.destinations.map(airportLabel).join(' · ')}
              </div>
              <h1 className="text-3xl font-extrabold sm:text-4xl">
                {trip.emoji} {trip.name}
              </h1>
              <p className="mt-1 text-sm text-celeste-100">
                Entre el {dayLabel(trip.windowStart)} y el {dayLabel(trip.windowEnd)} · {trip.nights} noches{trip.flexibleNights ? ` (± ${trip.flexibleNights})` : ''}
                {trip.arrivalTarget && ` · llegar antes de las ${trip.arrivalTarget}`}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex -space-x-2">
                {trip.participants.slice(0, 7).map((p) => <Avatar key={p.id} p={p} size={34} ring />)}
                {trip.participants.length > 7 && <span className="grid h-[34px] w-[34px] place-items-center rounded-full bg-white/20 text-xs font-bold ring-2 ring-white">+{trip.participants.length - 7}</span>}
              </div>
              {selected && (
                <div className="hidden rounded-xl bg-white/10 px-3 py-2 text-right backdrop-blur sm:block">
                  <div className="text-[11px] uppercase tracking-wide text-celeste-100">Fechas tentativas</div>
                  <div className="font-semibold">{dayLabel(selected.arrive)} → {dayLabel(selected.depart)}</div>
                  <div className="text-xs text-celeste-100">{money(selected.groupTotal)} el grupo · {bought}/{trip.participants.length} con pasaje</div>
                </div>
              )}
            </div>
          </div>
        </div>
        {/* Tabs desktop */}
        <nav className="relative mx-auto hidden max-w-6xl gap-1 px-4 sm:px-6 md:flex">
          {TABS.map((x) => (
            <button key={x.id} onClick={() => setTab(x.id)} className={`flex items-center gap-2 rounded-t-xl px-4 py-2.5 text-sm font-semibold transition ${tab === x.id ? 'bg-ink-50 text-celeste-700' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}>
              <x.icon size={16} /> {x.label}
            </button>
          ))}
        </nav>
      </header>

      {STANDALONE ? (
        <div className="mx-auto mt-4 max-w-6xl px-4 sm:px-6">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <Info size={18} className="mt-0.5 shrink-0" />
            <div>
              <b>Vista previa:</b> los precios y horarios son estimados y el viaje se guarda sólo en este dispositivo. Los links para sacar pasajes sí son reales. Para precios reales y compartir con el grupo, hay que publicar la app con su servidor.
            </div>
          </div>
        </div>
      ) : providers?.active === 'demo' && (
        <div className="mx-auto mt-4 max-w-6xl px-4 sm:px-6">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <Info size={18} className="mt-0.5 shrink-0" />
            <div>
              <b>Modo demo:</b> los precios y horarios son estimaciones para probar la app. Para ver vuelos reales configurá una clave de SerpApi (Google Flights), Travelpayouts o Duffel en el archivo <code>.env</code> del servidor. Los links de compra sí son reales.
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto mt-5 max-w-6xl px-4 sm:px-6">
        {tab === 'grupo' && <GroupTab {...props} onJoin={() => setJoinOpen(true)} />}
        {tab === 'fechas' && <DatesTab {...props} loading={cal.loading} calendars={cal.cals} deep={deep} setDeep={setDeep} providers={providers} />}
        {tab === 'vuelos' && <FlightsTab {...props} />}
        {tab === 'compra' && <BuyTab {...props} />}
        {tab === 'extras' && <ExtrasTab {...props} />}
      </main>

      {/* Tabs mobile */}
      <nav className="fixed inset-x-0 bottom-0 z-[900] grid grid-cols-5 border-t border-ink-100 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {TABS.map((x) => (
          <button key={x.id} onClick={() => setTab(x.id)} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${tab === x.id ? 'text-celeste-600' : 'text-ink-500'}`}>
            <x.icon size={20} /> {x.label.split(' ')[0]}
          </button>
        ))}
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
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">En esta vista previa el viaje vive sólo en tu celular, así que el link no sirve para otros. Para probar, agregá a tus compañeros a mano desde <b>Grupo → Agregar</b>. Cuando la app esté publicada con su servidor, este botón comparte el link real.</p>
        ) : (<>
        <p className="text-sm text-ink-500">Mandá este link: cada uno se suma con su nombre y su ciudad, y marca los días que no puede. No hace falta crear cuenta.</p>
        <div className="mt-4 flex gap-2">
          <input readOnly className="input font-mono text-xs" value={shareUrl} onFocus={(e) => e.target.select()} />
          <CopyButton text={shareUrl} className="btn-primary" />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a className="btn bg-[#25d366] text-white hover:brightness-95" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${trip.emoji} ¡Sumate a "${trip.name}"! Poné desde dónde salís y vemos qué fechas y vuelos nos convienen a todos: ${shareUrl}`)}`}>
            WhatsApp
          </a>
          <CopyButton text={`${trip.emoji} ¡Sumate a "${trip.name}"! ${shareUrl}`} label="Copiar invitación" />
        </div>
        </>)}
        {!me && (
          <button className="btn-sun mt-4 w-full" onClick={() => { setShareOpen(false); setJoinOpen(true); }}>
            Primero, sumarme yo
          </button>
        )}
      </Modal>
    </div>
  );
}

function JoinModal({ open, trip, onClose, onPick, onCreate }: { open: boolean; trip: Trip; onClose: () => void; onPick: (id: string) => void; onCreate: (name: string, origin: string) => Promise<void> }) {
  const [name, setName] = useState('');
  const [origin, setOrigin] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title="¿Quién sos?">
      {trip.participants.length > 0 && (
        <>
          <p className="label">Ya en el grupo</p>
          <div className="mb-5 flex flex-wrap gap-2">
            {trip.participants.map((p) => (
              <button key={p.id} onClick={() => onPick(p.id)} className="flex items-center gap-2 rounded-full border border-ink-100 py-1 pl-1 pr-3 text-sm font-semibold hover:border-celeste-300 hover:bg-celeste-50">
                <Avatar p={p} size={26} /> {p.name}
              </button>
            ))}
          </div>
          <p className="label">O sumate</p>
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
        <input className="input" placeholder="Tu nombre" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus />
        <AirportSelect value={origin} onChange={setOrigin} placeholder="¿Desde dónde salís?" />
        {origin && isLocal({ origin } as Participant, trip) && <p className="text-xs text-emerald-700">¡Vivís en el destino! No vas a necesitar vuelo 🙌</p>}
        <button className="btn-primary w-full" disabled={!name.trim() || !origin || busy}>
          {busy && <Loader2 className="animate-spin" size={16} />} Sumarme al viaje
        </button>
      </form>
    </Modal>
  );
}
