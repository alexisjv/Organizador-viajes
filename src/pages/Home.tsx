import { useEffect, useState } from 'react';
import { ArrowRight, Briefcase, CalendarRange, Loader2, MapPin, Palmtree, Plane, Share2, Sparkles, Ticket, Users } from 'lucide-react';
import { airportsOfProvince, airportByIata } from '../../shared/airports';
import { addDays } from '../../shared/matching';
import type { Trip } from '../../shared/types';
import { api } from '../lib/api';
import { navigate } from '../lib/router';
import { recentTrips, rememberTrip } from '../lib/useTrip';
import { STANDALONE } from '../lib/env';
import { ensureExampleTrip } from '../lib/localApi';
import { todayIso } from '../lib/format';
import { ProvinceSelect } from '../components/ui';

const QUICK: { label: string; province: string; iata: string; emoji: string }[] = [
  { label: 'Bariloche', province: 'Río Negro', iata: 'BRC', emoji: '🏔️' },
  { label: 'Iguazú', province: 'Misiones', iata: 'IGR', emoji: '🌊' },
  { label: 'Salta', province: 'Salta', iata: 'SLA', emoji: '🌵' },
  { label: 'Mendoza', province: 'Mendoza', iata: 'MDZ', emoji: '🍷' },
  { label: 'Ushuaia', province: 'Tierra del Fuego', iata: 'USH', emoji: '🐧' },
  { label: 'El Calafate', province: 'Santa Cruz', iata: 'FTE', emoji: '🧊' },
  { label: 'Córdoba', province: 'Córdoba', iata: 'COR', emoji: '⛰️' },
  { label: 'Buenos Aires', province: 'Ciudad de Buenos Aires', iata: 'AEP', emoji: '🏙️' },
];
const EMOJIS = ['✈️', '🏔️', '🌊', '🍷', '🌵', '🐧', '💼', '🎉', '🏖️', '⛺', '🧉', '🎒'];

export function Home() {
  const [recent, setRecent] = useState(recentTrips);
  useEffect(() => {
    if (!STANDALONE) return;
    ensureExampleTrip()
      .then((id) => api.getTrip(id))
      .then((t) => {
        if (!recentTrips().some((r) => r.id === t.id)) rememberTrip(t);
        setRecent(recentTrips());
      })
      .catch(() => {});
  }, []);
  const start = addDays(todayIso(), 21);
  const [form, setForm] = useState({
    name: '',
    emoji: '✈️',
    purpose: 'ocio' as Trip['purpose'],
    province: '',
    destinations: [] as string[],
    windowStart: start,
    windowEnd: addDays(start, 30),
    nights: 4,
    flexibleNights: 1,
    arrivalTarget: '',
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const pickProvince = (p: string) => {
    const airports = airportsOfProvince(p).map((a) => a.iata);
    setForm((f) => ({ ...f, province: p, destinations: airports.slice(0, 1) }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!form.destinations.length) return setErr('Elegí el destino');
    if (form.windowEnd <= form.windowStart) return setErr('La fecha final tiene que ser posterior a la inicial');
    setSaving(true);
    try {
      const dest = airportByIata(form.destinations[0])!;
      const t = await api.createTrip({
        name: form.name.trim() || `${form.purpose === 'trabajo' ? 'Viaje de trabajo' : 'Escapada'} a ${dest.city}`,
        emoji: form.emoji,
        purpose: form.purpose,
        destinationProvince: form.province,
        destinations: form.destinations,
        windowStart: form.windowStart,
        windowEnd: form.windowEnd,
        nights: form.nights,
        flexibleNights: form.flexibleNights,
        arrivalTarget: form.arrivalTarget || undefined,
      });
      navigate(`/t/${t.id}?nuevo=1`);
    } catch (e) {
      setErr((e as Error).message);
      setSaving(false);
    }
  };

  const provAirports = form.province ? airportsOfProvince(form.province) : [];

  return (
    <div>
      {/* HERO */}
      <section className="relative overflow-hidden bg-gradient-to-br from-celeste-700 via-celeste-600 to-celeste-400 text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-sol-400/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-10 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 pb-24 pt-10 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pb-32 lg:pt-16">
          <div>
            <div className="mb-8 flex items-center gap-2 text-lg font-display font-extrabold">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/15 backdrop-blur">🧭</span> Rumbo Común
            </div>
            <h1 className="text-4xl font-extrabold leading-[1.05] sm:text-5xl lg:text-6xl">
              Viven lejos.
              <br />
              <span className="text-sol-300">Viajan juntos.</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg text-celeste-50/90">
              Organizá un viaje con compañeros o amigos de distintas provincias. Comparamos los vuelos de cada uno, encontramos las fechas en que a todos les conviene y te dejamos el pasaje a un clic.
            </p>
            <div className="mt-8 grid max-w-lg grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {[
                [Users, 'Sumá al grupo'],
                [CalendarRange, 'Coincidí fechas'],
                [Plane, 'Compará vuelos'],
                [Ticket, 'Sacá el pasaje'],
              ].map(([Icon, t], i) => {
                const I = Icon as typeof Users;
                return (
                  <div key={i} className="rounded-xl bg-white/10 p-3 backdrop-blur">
                    <I size={18} className="mb-1.5 text-sol-300" />
                    <span className="font-semibold">{t as string}</span>
                  </div>
                );
              })}
            </div>
            <Plane className="mt-10 hidden animate-fly text-white/40 lg:block" size={56} />
          </div>

          {/* FORM */}
          <form onSubmit={submit} className="card animate-pop self-start p-5 text-ink-900 shadow-lift sm:p-6">
            <h2 className="mb-1 text-xl font-bold">Armá el viaje</h2>
            <p className="mb-5 text-sm text-ink-500">Después compartís el link y cada uno se suma desde su provincia.</p>

            <div className="mb-4 grid grid-cols-2 gap-2">
              {(['ocio', 'trabajo'] as const).map((p) => (
                <button type="button" key={p} onClick={() => set('purpose', p)} className={`flex items-center justify-center gap-2 rounded-xl border-2 p-2.5 text-sm font-semibold transition ${form.purpose === p ? 'border-celeste-500 bg-celeste-50 text-celeste-700' : 'border-ink-100 text-ink-500 hover:border-ink-300'}`}>
                  {p === 'ocio' ? <Palmtree size={16} /> : <Briefcase size={16} />} {p === 'ocio' ? 'Ocio' : 'Trabajo'}
                </button>
              ))}
            </div>

            <label className="label">Destino</label>
            <div className="scrollbar-thin -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
              {QUICK.map((q) => (
                <button type="button" key={q.iata} onClick={() => { setForm((f) => ({ ...f, province: q.province, destinations: [q.iata], emoji: f.emoji === '✈️' ? q.emoji : f.emoji })); }} className={`chip shrink-0 border py-1 text-sm transition ${form.destinations[0] === q.iata ? 'border-celeste-500 bg-celeste-500 text-white' : 'border-ink-100 bg-white text-ink-700 hover:border-celeste-300'}`}>
                  {q.emoji} {q.label}
                </button>
              ))}
            </div>
            <ProvinceSelect value={form.province} onChange={pickProvince} />
            {provAirports.length > 1 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {provAirports.map((a) => {
                  const on = form.destinations.includes(a.iata);
                  return (
                    <button type="button" key={a.iata} onClick={() => set('destinations', on ? form.destinations.filter((x) => x !== a.iata) : [...form.destinations, a.iata])} className={`chip border py-1 ${on ? 'border-celeste-500 bg-celeste-50 text-celeste-700' : 'border-ink-100 text-ink-500'}`}>
                      <MapPin size={12} /> {a.city} ({a.iata})
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="label">Desde</label>
                <input type="date" className="input" min={todayIso()} value={form.windowStart} onChange={(e) => set('windowStart', e.target.value)} />
              </div>
              <div>
                <label className="label">Hasta</label>
                <input type="date" className="input" min={form.windowStart} value={form.windowEnd} onChange={(e) => set('windowEnd', e.target.value)} />
              </div>
            </div>
            <p className="mt-1 text-xs text-ink-500">Ventana en la que podría ser el viaje. Buscamos las mejores fechas adentro.</p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="label">Noches</label>
                <div className="flex items-center gap-2">
                  <input type="number" min={1} max={30} className="input" value={form.nights} onChange={(e) => set('nights', +e.target.value)} />
                  <select className="input w-auto" value={form.flexibleNights} onChange={(e) => set('flexibleNights', +e.target.value)} title="Flexibilidad">
                    <option value={0}>exacto</option>
                    <option value={1}>± 1</option>
                    <option value={2}>± 2</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="label">{form.purpose === 'trabajo' ? 'Llegar antes de' : 'Llegar antes de (opc.)'}</label>
                <input type="time" className="input" value={form.arrivalTarget} onChange={(e) => set('arrivalTarget', e.target.value)} />
              </div>
            </div>

            <div className="mt-4">
              <label className="label">Nombre del viaje</label>
              <div className="flex gap-2">
                <select className="input w-16 px-2 text-center text-lg" value={form.emoji} onChange={(e) => set('emoji', e.target.value)} aria-label="Emoji">
                  {EMOJIS.map((e) => <option key={e}>{e}</option>)}
                </select>
                <input className="input" placeholder={form.purpose === 'trabajo' ? 'Ej: Kickoff anual equipo Ventas' : 'Ej: Finde largo con los chicos'} value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={80} />
              </div>
            </div>

            {err && <p className="mt-3 text-sm font-medium text-rose-600">{err}</p>}
            <button className="btn-primary mt-5 w-full py-3 text-base" disabled={saving}>
              {saving ? <Loader2 className="animate-spin" size={18} /> : <Sparkles size={18} />} Crear viaje y invitar
            </button>
          </form>
        </div>
      </section>

      <main className="relative z-10 mx-auto -mt-12 max-w-6xl px-4 pb-16 sm:px-6">
        {recent.length > 0 && (
          <section className="mb-10">
            <h2 className="mb-3 text-lg font-bold">Tus viajes</h2>
            {STANDALONE && <p className="-mt-2 mb-3 text-sm text-ink-500">Abrí el viaje de ejemplo para ver cómo funciona, o creá el tuyo arriba.</p>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {recent.map((r) => (
                <button key={r.id} onClick={() => navigate(`/t/${r.id}`)} className="card group flex items-center gap-3 p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lift">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-celeste-50 text-2xl">{r.emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{r.name}</span>
                    <span className="text-xs text-ink-500">{r.destination}</span>
                  </span>
                  <ArrowRight size={16} className="text-ink-300 transition group-hover:translate-x-1 group-hover:text-celeste-600" />
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="grid gap-4 md:grid-cols-3">
          {[
            { icon: Share2, title: 'Un link para todos', text: 'Cada persona se suma desde su celu, elige su ciudad de origen y marca los días que no puede. Todo se actualiza en vivo.' },
            { icon: CalendarRange, title: 'Fechas que convienen a todos', text: 'Cruzamos los precios de cada ruta día por día y te sugerimos las combinaciones más baratas para el grupo, con feriados marcados.' },
            { icon: Ticket, title: 'Del precio al pasaje', text: 'Links directos a Aerolíneas Argentinas, Flybondi, JetSMART y metabuscadores, con la búsqueda ya cargada. Seguimiento de quién ya compró.' },
          ].map((f) => (
            <div key={f.title} className="card p-5">
              <f.icon className="mb-3 text-celeste-600" />
              <h3 className="font-bold">{f.title}</h3>
              <p className="mt-1 text-sm text-ink-500">{f.text}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
