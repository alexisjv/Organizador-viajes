import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Loader2, Mic, MicOff, Plane, Send, Sparkles } from 'lucide-react';
import { airportByIata } from '../../shared/airports';
import type { PlanOption, PlanResult } from '../../shared/planner';
import { googleFlightsUrl } from '../../shared/links';
import { api } from '../lib/api';
import { STANDALONE } from '../lib/env';
import { dayNum, duration, money, monthShort, time } from '../lib/format';
import { navigate } from '../lib/router';
import { useProviders } from '../lib/useData';

const EXAMPLES = [
  'Tengo 3 días libres en diciembre, salgo de Córdoba y no sé a dónde ir. Quiero naturaleza.',
  'Somos 3: uno de Rosario, uno de Salta y otro de Buenos Aires. Queremos ir a Bariloche un finde largo en enero.',
  'Salgo de Mendoza, quiero playa o calor en febrero, una semana, gastando lo menos posible.',
];

const wd = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '');
const city = (iata: string) => airportByIata(iata)?.city ?? iata;

// Dictado por voz del navegador (el audio no sale del celular: lo transcribe el propio sistema).
type Rec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const getRecognition = (): (new () => Rec) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const STEPS = ['Entendiendo lo que contaste…', 'Buscando feriados y fines de semana…', 'Comparando fechas…', 'Consultando vuelos reales…'];

export function AiPlanner() {
  const providers = useProviders();
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<PlanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const recRef = useRef<Rec | null>(null);
  const baseText = useRef('');
  const enabled = !STANDALONE && providers?.assistant !== false;

  useEffect(() => {
    if (!busy) return;
    setStep(0);
    const id = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 2200);
    return () => clearInterval(id);
  }, [busy]);

  const toggleMic = () => {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const R = getRecognition();
    if (!R) {
      setError('Tu navegador no permite dictar desde acá. Usá el micrófono del teclado del celular 🎤.');
      return;
    }
    const rec = new R();
    rec.lang = 'es-AR';
    rec.interimResults = true;
    rec.continuous = true;
    baseText.current = text ? text.trim() + ' ' : '';
    rec.onresult = (e) => {
      let said = '';
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      setText(baseText.current + said);
    };
    rec.onend = () => setListening(false);
    rec.onerror = (e) => {
      setListening(false);
      if (e.error === 'not-allowed') setError('Necesito permiso para usar el micrófono. También podés dictar con el teclado del celular.');
    };
    recRef.current = rec;
    setError(null);
    setListening(true);
    rec.start();
  };

  const ask = async (full: string) => {
    if (busy) return;
    recRef.current?.stop();
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await api.assistant(full));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const fullText = () => (answer.trim() ? `${text.trim()}\n${answer.trim()}` : text.trim());

  return (
    <section className="card overflow-hidden" aria-label="Asistente de viajes con IA">
      <div className="relative p-5 sm:p-6" style={{ background: 'linear-gradient(135deg, rgb(var(--c-violet-100)), rgb(var(--c-celeste-100)))' }}>
        <div className="mb-3 flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-2xl bg-paper text-violet-600 shadow-sm"><Sparkles size={18} /></span>
          <div>
            <h2 className="text-lg font-bold leading-tight">Contale a la IA tu viaje</h2>
            <p className="text-xs text-ink-700">Aunque no sepas las fechas ni el destino: te decimos qué días te conviene.</p>
          </div>
        </div>
        <div className="relative">
          <textarea
            id="ai-text"
            className="input min-h-[6.5rem] resize-none pb-12 pr-3 text-base"
            placeholder="Ej: tengo 3 días libres en diciembre, salgo de Córdoba y no sé a dónde ir…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim()) ask(fullText()); }}
            disabled={!enabled}
            maxLength={2000}
          />
          <div className="absolute bottom-2 right-2 flex gap-2">
            <button type="button" onClick={toggleMic} disabled={!enabled} className={`grid h-10 w-10 place-items-center rounded-full transition active:scale-90 ${listening ? 'bg-rose-500 text-white' : 'bg-ink-100 text-ink-700 hover:bg-ink-100/70'}`} aria-label={listening ? 'Dejar de escuchar' : 'Hablar'} title={listening ? 'Dejar de escuchar' : 'Hablar'}>
              {listening ? <span className="relative flex"><MicOff size={18} /><span className="absolute -inset-2 animate-ping rounded-full bg-rose-400/50" /></span> : <Mic size={18} />}
            </button>
            <button type="button" onClick={() => ask(fullText())} disabled={!enabled || busy || text.trim().length < 8} className="btn-primary h-10 px-4" style={{ background: 'rgb(var(--c-violet-600))' }}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Buscar
            </button>
          </div>
        </div>
        {listening && <p className="mt-2 animate-pop text-sm font-semibold text-rose-600">🎙️ Te escucho… hablá tranquilo y tocá el micrófono para terminar.</p>}
        {!enabled && (
          <p className="mt-2 text-sm text-ink-700">{STANDALONE ? 'El asistente con IA funciona en la app publicada.' : 'El asistente con IA todavía no está activado (falta la clave de Anthropic en el servidor).'}</p>
        )}
        {enabled && !text && !result && (
          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" onClick={() => setText(ex)} className="rounded-2xl bg-paper/80 px-3 py-1.5 text-left text-xs text-ink-700 shadow-sm transition hover:bg-paper">“{ex}”</button>
            ))}
          </div>
        )}
      </div>

      {(busy || error || result) && (
        <div className="border-t border-ink-100 p-5 sm:p-6">
          {busy && (
            <div className="flex items-center gap-3 text-sm font-semibold text-ink-700">
              <Plane size={18} className="animate-fly text-violet-600" />
              <span key={step} className="animate-pop">{STEPS[step]}</span>
            </div>
          )}
          {error && <p className="rounded-2xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          {result && <Results r={result} answer={answer} setAnswer={setAnswer} onAnswer={() => ask(fullText())} busy={busy} />}
        </div>
      )}
    </section>
  );
}

function Results({ r, answer, setAnswer, onAnswer, busy }: { r: PlanResult; answer: string; setAnswer: (s: string) => void; onAnswer: () => void; busy: boolean }) {
  const i = r.intent;
  const dests = i.destinations.length ? i.destinations : i.destinationIdeas;
  return (
    <div className="space-y-4">
      <p className="text-sm">{i.summary}</p>
      <div className="flex flex-wrap gap-1.5">
        {i.origins.map((o) => <span key={o} className="chip bg-ink-100 text-ink-700">🛫 {city(o)}</span>)}
        {dests.map((d) => <span key={d} className="chip bg-violet-100 text-violet-800">{i.destinations.length ? '📍' : '💡'} {city(d)}</span>)}
        {i.daysOff != null && <span className="chip bg-emerald-50 text-emerald-700">{i.daysOff} días libres</span>}
        {i.tripDays != null && <span className="chip bg-emerald-50 text-emerald-700">{i.tripDays} días de viaje</span>}
        <span className="chip bg-ink-100 text-ink-700">🗓️ {dayNum(i.windowStart)} {monthShort(i.windowStart)} → {dayNum(i.windowEnd)} {monthShort(i.windowEnd)}</span>
      </div>

      {i.missing.length > 0 && (
        <form className="rounded-2xl bg-sol-300/30 p-3" onSubmit={(e) => { e.preventDefault(); if (answer.trim()) onAnswer(); }}>
          <p className="mb-2 text-sm font-semibold">{i.missing.join(' ')}</p>
          <div className="flex gap-2">
            <input className="input py-2" placeholder="Tu respuesta…" value={answer} onChange={(e) => setAnswer(e.target.value)} aria-label="Respuesta para la IA" />
            <button className="btn-primary py-2" disabled={busy || !answer.trim()}>Seguir</button>
          </div>
        </form>
      )}

      {r.options.length > 0 && (
        <>
          <h3 className="eyebrow">Te conviene viajar</h3>
          <div className="stagger grid gap-3 lg:grid-cols-3 [&>*]:min-w-0">
            {r.options.map((o, k) => <OptionCard key={`${o.destination}${o.window.start}`} o={o} best={k === 0} intent={i} />)}
          </div>
          <p className="text-xs text-ink-500">
            {r.options.every((o) => o.real) ? 'Precios reales de Google Flights para el día de ida y el de vuelta, por persona.' : 'Algunos precios son estimados.'} Pueden cambiar al comprar.
          </p>
        </>
      )}
      {i.origins.length > 0 && r.options.length === 0 && i.missing.length === 0 && (
        <p className="text-sm text-ink-500">No encontramos fechas que cumplan todo. Probá ampliar el período o los días libres.</p>
      )}
    </div>
  );
}

function OptionCard({ o, best, intent }: { o: PlanOption; best: boolean; intent: PlanResult['intent'] }) {
  const [creating, setCreating] = useState(false);
  const w = o.window;
  const create = async () => {
    setCreating(true);
    try {
      const d = airportByIata(o.destination)!;
      const t = await api.createTrip({
        name: `${intent.purpose === 'trabajo' ? 'Viaje de trabajo' : 'Escapada'} a ${d.city}`,
        purpose: intent.purpose,
        destinationProvince: d.province,
        destinations: [o.destination],
        windowStart: w.start,
        windowEnd: w.end,
        nights: Math.max(1, w.days - 1),
        flexibleNights: 0,
      });
      try { sessionStorage.setItem('rc:pending-origin', intent.origins[0] ?? ''); } catch { /* sin storage */ }
      navigate(`/t/${t.id}?nuevo=1`);
    } catch {
      setCreating(false);
    }
  };
  const leg = o.legs[0];
  return (
    <article className={`flex flex-col rounded-3xl border-2 p-4 ${best ? 'border-violet-500 bg-violet-50/40' : 'border-ink-100'}`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-bold">📍 {city(o.destination)}</span>
        {best && <span className="chip bg-violet-600 text-white">⭐ Mejor opción</span>}
      </div>
      <div className="font-display text-xl font-extrabold capitalize">{wd(w.start)} {dayNum(w.start)} → {wd(w.end)} {dayNum(w.end)} {monthShort(w.end)}</div>
      <p className="text-sm text-ink-700">
        <b>{w.days} días de viaje</b>{w.workdaysUsed > 0 ? ` pidiendo ${w.workdaysUsed} ${w.workdaysUsed === 1 ? 'día' : 'días'}` : ' sin pedir días'}
        {w.holidays.length > 0 && <span className="text-violet-700"> · 🎉 {w.holidays.length} {w.holidays.length === 1 ? 'feriado' : 'feriados'}</span>}
      </p>
      {leg && (
        <div className="mt-3 space-y-1 rounded-2xl bg-paper p-3 text-xs">
          {leg.ida && <div><b>Ida</b> {time(leg.ida.departure)} → {time(leg.ida.arrival)} · {leg.ida.airlines[0]} · {leg.ida.stops ? `${leg.ida.stops} escala` : 'directo'} · {duration(leg.ida.durationMin)}</div>}
          {leg.vuelta && <div><b>Vuelta</b> {time(leg.vuelta.departure)} → {time(leg.vuelta.arrival)} · {leg.vuelta.airlines[0]} · {leg.vuelta.stops ? `${leg.vuelta.stops} escala` : 'directo'}</div>}
          {!leg.ida || !leg.vuelta ? <div className="text-ink-500">Sin vuelos para alguno de esos días.</div> : null}
        </div>
      )}
      <div className="mt-3 flex items-end justify-between">
        <div>
          <div className="text-2xl font-extrabold tabular-nums">{money(o.perPerson)}</div>
          <div className="text-xs text-ink-500">ida y vuelta {o.legs.length > 1 ? 'promedio por persona' : 'por persona'}{o.real ? '' : ' · estimado'}</div>
        </div>
      </div>
      <div className="mt-3 grid gap-2">
        <button className="btn-primary py-2.5" style={{ background: 'rgb(var(--c-violet-600))' }} onClick={create} disabled={creating}>
          {creating ? <Loader2 size={16} className="animate-spin" /> : null} Armar este viaje <ArrowRight size={16} />
        </button>
        <a className="btn-outline py-2 text-xs" href={googleFlightsUrl({ from: o.legs[0]?.origin ?? '', to: o.destination, date: w.start, returnDate: w.end })} target="_blank" rel="noopener noreferrer">Ver en Google Flights</a>
      </div>
    </article>
  );
}
