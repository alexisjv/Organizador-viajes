import { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, Loader2, Minus, Plus, X } from 'lucide-react';
import { airportsOfProvince, airportByIata } from '../../shared/airports';
import { addDays } from '../../shared/matching';
import type { Trip } from '../../shared/types';
import { api } from '../lib/api';
import { navigate } from '../lib/router';
import { forgetTrip, readCopy, recentTrips, rememberTrip } from '../lib/useTrip';
import { STANDALONE } from '../lib/env';
import { ensureExampleTrip } from '../lib/localApi';
import { todayIso } from '../lib/format';
import { Clouds, Landscape, regionOf, THEMES, themeVars } from '../lib/theme';
import { ThemeToggle } from '../components/ThemeToggle';
import { AiPlanner } from '../components/AiPlanner';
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
  const [sure, setSure] = useState<string | null>(null);
  // Limpieza: los viajes que ya no existen en el servidor y de los que no hay copia para
  // restaurarlos se sacan solos de la lista. Sólo ante un "no existe" claro (404), nunca
  // por un error de conexión o porque el servidor esté despertando.
  useEffect(() => {
    if (STANDALONE) return;
    let alive = true;
    Promise.all(
      recentTrips().map(async (r) => {
        try {
          const res = await fetch(`/api/trips/${r.id}`);
          if (res.status === 404 && !readCopy(r.id)) forgetTrip(r.id);
        } catch {
          /* sin conexión: no tocar nada */
        }
      }),
    ).then(() => alive && setRecent(recentTrips()));
    return () => { alive = false; };
  }, []);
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
    emoji: '',
    purpose: 'ocio' as Trip['purpose'],
    province: '',
    destinations: [] as string[],
    windowStart: start,
    windowEnd: addDays(start, 30),
    nights: 4,
    flexibleNights: 1,
    arrivalTarget: '',
  });
  const [other, setOther] = useState(false);
  const [more, setMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!form.destinations.length) return setErr('Elegí a dónde van');
    if (form.windowEnd <= form.windowStart) return setErr('La fecha "hasta" tiene que ser después de "desde"');
    setSaving(true);
    try {
      const dest = airportByIata(form.destinations[0])!;
      const quick = QUICK.find((q) => q.iata === dest.iata);
      const t = await api.createTrip({
        name: form.name.trim() || `${form.purpose === 'trabajo' ? 'Viaje de trabajo' : 'Escapada'} a ${dest.city}`,
        emoji: form.emoji || quick?.emoji || (form.purpose === 'trabajo' ? '💼' : '✈️'),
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

  const destTheme = form.province ? THEMES[regionOf(form.province)] : THEMES.centro;
  const provAirports = form.province ? airportsOfProvince(form.province) : [];

  return (
    <div className="themed min-h-screen pb-16" style={themeVars(destTheme)}>
      <section className="relative overflow-hidden text-white transition-[background] duration-500" style={{ background: `linear-gradient(135deg, ${destTheme.from}, ${destTheme.to})` }}>
        <Clouds />
        <Landscape region={form.province ? regionOf(form.province) : 'centro'} className="pointer-events-none absolute inset-x-0 bottom-0 h-32 w-full" />
        <div className="relative mx-auto max-w-3xl px-4 pb-28 pt-6 text-center sm:px-6">
          <div className="mb-10 flex items-center justify-between">
            <span className="font-display text-lg font-extrabold">🧭 Rumbo Común</span>
            <ThemeToggle />
          </div>
          <h1 className="animate-rise text-4xl font-extrabold leading-[1.05] [text-wrap:balance] sm:text-6xl">Viven lejos. <span className="relative inline-block text-[#fcd772]">Viajan juntos.<svg className="absolute -bottom-2 left-0 w-full" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden><path d="M2 9 Q50 1 100 7 T198 4" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" strokeDasharray="4 6" /></svg></span></h1>
          <p className="mx-auto mt-4 max-w-md text-lg text-white/90">Cada uno sale desde su provincia. Nosotros encontramos las fechas y los vuelos que les sirven a todos.</p>
        </div>
      </section>

      <main className="relative z-10 mx-auto -mt-20 max-w-3xl space-y-6 px-4 sm:px-6">
        <AiPlanner />
        <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-ink-500" aria-hidden>
          <span className="h-px flex-1 bg-ink-100" /> o armalo vos <span className="h-px flex-1 bg-ink-100" />
        </div>
        <form onSubmit={submit} className="card animate-rise space-y-7 p-5 sm:p-7">
          <section>
            <h2 className="mb-3 text-lg font-bold">¿A dónde van?</h2>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {QUICK.map((q) => {
                const th = THEMES[regionOf(q.province)];
                const on = form.destinations[0] === q.iata && !other;
                return (
                  <button type="button" key={q.iata}
                    onClick={() => { setOther(false); setForm((f) => ({ ...f, province: q.province, destinations: [q.iata] })); }}
                    className={`group relative flex aspect-[4/3] flex-col items-start justify-end overflow-hidden rounded-2xl p-2.5 text-left text-white transition duration-300 hover:-translate-y-1 hover:shadow-lift active:scale-95 ${on ? 'scale-[1.03] shadow-lift ring-4 ring-offset-2 ring-offset-paper' : 'opacity-90 hover:opacity-100'}`}
                    style={{ background: `linear-gradient(150deg, ${th.from}, ${th.to})`, ['--tw-ring-color' as string]: th.from }}>
                    <span className={`absolute right-2 top-1.5 text-2xl transition-transform duration-300 group-hover:scale-125 ${on ? 'animate-wiggle' : ''}`}>{q.emoji}</span>
                    {on && <span className="absolute left-2 top-2 grid h-5 w-5 animate-pop place-items-center rounded-full bg-white text-[11px] font-black" style={{ color: th.from }}>✓</span>}
                    <span className="text-sm font-bold leading-tight">{q.label}</span>
                  </button>
                );
              })}
              <button type="button" onClick={() => setOther(true)} className={`flex aspect-[4/3] items-end rounded-2xl bg-ink-100/80 p-2.5 text-left text-sm font-bold text-ink-700 transition hover:bg-ink-100 ${other ? 'ring-4 ring-ink-300 ring-offset-2' : ''}`}>
                Otro destino…
              </button>
            </div>
            {other && (
              <div className="mt-3 space-y-2">
                <ProvinceSelect value={form.province} onChange={(p) => setForm((f) => ({ ...f, province: p, destinations: airportsOfProvince(p).slice(0, 1).map((a) => a.iata) }))} />
                {provAirports.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {provAirports.map((a) => {
                      const on = form.destinations.includes(a.iata);
                      return (
                        <button type="button" key={a.iata} onClick={() => set('destinations', on ? form.destinations.filter((x) => x !== a.iata) : [...form.destinations, a.iata])} className={`chip py-1.5 ${on ? 'bg-[var(--t-soft)] text-[var(--t-ink)]' : 'bg-ink-100/70 text-ink-500'}`}>
                          {a.city} ({a.iata})
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-1 text-lg font-bold">¿Entre qué fechas podría ser?</h2>
            <p className="mb-3 text-sm text-ink-500">Dejá un rango amplio: adentro buscamos los mejores días.</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="h-from">Desde</label>
                <input id="h-from" type="date" className="input" min={todayIso()} value={form.windowStart} onChange={(e) => set('windowStart', e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="h-to">Hasta</label>
                <input id="h-to" type="date" className="input" min={form.windowStart} value={form.windowEnd} onChange={(e) => set('windowEnd', e.target.value)} />
              </div>
            </div>
          </section>

          <section className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-bold">¿Cuántas noches?</h2>
            <div className="flex items-center gap-1 rounded-full bg-ink-100/70 p-1">
              <button type="button" className="grid h-10 w-10 place-items-center rounded-full bg-paper shadow-sm disabled:opacity-40" onClick={() => set('nights', Math.max(1, form.nights - 1))} disabled={form.nights <= 1} aria-label="Una noche menos"><Minus size={16} /></button>
              <span className="w-12 text-center text-xl font-extrabold tabular-nums">{form.nights}</span>
              <button type="button" className="grid h-10 w-10 place-items-center rounded-full bg-paper shadow-sm" onClick={() => set('nights', Math.min(30, form.nights + 1))} aria-label="Una noche más"><Plus size={16} /></button>
            </div>
          </section>

          <section>
            <button type="button" className="flex items-center gap-1 text-sm font-semibold text-ink-500 hover:text-ink-900" onClick={() => setMore((m) => !m)}>
              Más opciones <ChevronDown size={16} className={`transition ${more ? 'rotate-180' : ''}`} />
            </button>
            {more && (
              <div className="mt-4 space-y-4">
                <div className="flex rounded-full bg-ink-100/70 p-1">
                  {(['ocio', 'trabajo'] as const).map((p) => (
                    <button type="button" key={p} onClick={() => set('purpose', p)} className={`flex-1 rounded-full py-2 text-sm font-bold transition ${form.purpose === p ? 'bg-paper shadow-sm' : 'text-ink-500'}`}>
                      {p === 'ocio' ? '🌴 Ocio' : '💼 Trabajo'}
                    </button>
                  ))}
                </div>
                <div>
                  <label className="label" htmlFor="h-name">Nombre del viaje</label>
                  <div className="flex gap-2">
                    <select className="input w-16 px-2 text-center text-lg" value={form.emoji} onChange={(e) => set('emoji', e.target.value)} aria-label="Emoji">
                      <option value="">🙂</option>
                      {EMOJIS.map((e) => <option key={e}>{e}</option>)}
                    </select>
                    <input id="h-name" className="input" placeholder={form.purpose === 'trabajo' ? 'Ej: Kickoff anual de Ventas' : 'Ej: Finde largo con los chicos'} value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={80} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label" htmlFor="h-flex">Flexibilidad</label>
                    <select id="h-flex" className="input" value={form.flexibleNights} onChange={(e) => set('flexibleNights', +e.target.value)}>
                      <option value={0}>Noches exactas</option>
                      <option value={1}>± 1 noche</option>
                      <option value={2}>± 2 noches</option>
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="h-arr">Llegar antes de</label>
                    <input id="h-arr" type="time" className="input" value={form.arrivalTarget} onChange={(e) => set('arrivalTarget', e.target.value)} />
                  </div>
                </div>
              </div>
            )}
          </section>

          {err && <p className="text-sm font-semibold text-rose-600">{err}</p>}
          <button className="btn-primary w-full py-4 text-base" disabled={saving}>
            {saving ? <Loader2 className="animate-spin" size={18} /> : null} Crear el viaje <ArrowRight size={18} />
          </button>
        </form>

        {recent.length > 0 && (
          <section className="mt-10">
            <h2 className="eyebrow mb-3 px-1">Tus viajes</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {recent.map((r) => {
                const th = THEMES[regionOf(r.destination)];
                return (
                  <div key={r.id} className="card group flex items-center gap-1 p-1.5 transition hover:-translate-y-0.5 hover:shadow-lift">
                    <button onClick={() => navigate(`/t/${r.id}`)} className="flex min-w-0 flex-1 items-center gap-3 rounded-[1.25rem] p-1.5 text-left">
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-2xl" style={{ background: `linear-gradient(150deg, ${th.from}, ${th.to})` }}>{r.emoji}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold">{r.name}</span>
                        <span className="text-sm text-ink-500">{r.destination}</span>
                      </span>
                    </button>
                    {sure === r.id ? (
                      <button className="btn shrink-0 bg-rose-600 px-3 py-2 text-xs text-white" onClick={() => { forgetTrip(r.id); setSure(null); setRecent(recentTrips()); }}>Quitar</button>
                    ) : (
                      <button className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-300 transition hover:bg-rose-50 hover:text-rose-600" onClick={() => setSure(r.id)} aria-label={`Quitar ${r.name} de mis viajes`} title="Quitar de mis viajes">
                        <X size={18} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <section className="mt-10 grid gap-3 sm:grid-cols-3">
          {[
            ['1', 'Invitá al grupo', 'Cada uno abre el link y pone desde dónde sale.'],
            ['2', 'Elijan la fecha', 'Te mostramos los días que le salen más baratos a todos.'],
            ['3', 'Saquen los pasajes', 'Vuelo sugerido para cada uno y el link para comprarlo.'],
          ].map(([n, t, d]) => (
            <div key={n} className="flex gap-3 rounded-3xl bg-paper/60 p-4 animate-rise">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--t-soft)] font-extrabold text-[var(--t-ink)]">{n}</span>
              <span>
                <b className="block">{t}</b>
                <span className="text-sm text-ink-500">{d}</span>
              </span>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
