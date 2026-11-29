import { useState } from 'react';
import { ArrowRight, Check, ExternalLink, Loader2, Plane, ShoppingBag } from 'lucide-react';
import type { FlightOption } from '../../shared/types';
import { airlineKey, bookingLinks } from '../../shared/links';
import { dayLabel, duration, money, time } from '../lib/format';
import { api } from '../lib/api';
import { Modal, SourceBadge } from './ui';

const AIRLINE_COLORS: Record<string, string> = {
  aerolineas: 'bg-[#0a3d7a] text-white',
  flybondi: 'bg-[#fdc82f] text-[#40146b]',
  jetsmart: 'bg-[#1d2f6f] text-white',
  otra: 'bg-ink-100 text-ink-700',
};

export function AirlineBadge({ name, logo }: { name: string; logo?: string }) {
  const k = airlineKey(name);
  return (
    <span className="inline-flex items-center gap-1.5">
      {logo ? (
        <img src={logo} alt="" className="h-5 w-5 rounded object-contain" />
      ) : (
        <span className={`grid h-5 w-5 place-items-center rounded text-[9px] font-black ${AIRLINE_COLORS[k]}`}>{name.slice(0, 2).toUpperCase()}</span>
      )}
      <span className="text-sm font-semibold">{name}</span>
    </span>
  );
}

export function FlightCard({
  f,
  selected,
  onSelect,
  highlight,
  arrivalTarget,
}: {
  f: FlightOption;
  selected?: boolean;
  onSelect?: () => void;
  highlight?: string;
  arrivalTarget?: string;
}) {
  const [buy, setBuy] = useState(false);
  const nextDay = f.arrival.slice(0, 10) > f.departure.slice(0, 10);
  const late = arrivalTarget && !nextDay && time(f.arrival) > arrivalTarget;
  return (
    <div className={`group relative rounded-xl border bg-paper p-3.5 transition ${selected ? 'border-[var(--t-from)] ring-4 ring-[var(--t-soft)]' : 'border-ink-100 hover:border-celeste-200 hover:shadow-card'}`}>
      {highlight && <span className="chip absolute -top-2.5 left-3 bg-sol-400 text-ink-900 shadow-sm">{highlight}</span>}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <AirlineBadge name={f.airlines[0]} logo={f.airlineLogo} />
            {f.airlines.length > 1 && <span className="text-xs text-ink-500">+ {f.airlines.slice(1).join(', ')}</span>}
          </div>
          <div className="flex items-center gap-3">
            <div>
              <div className="text-xl font-bold tabular-nums">{time(f.departure)}</div>
              <div className="text-xs font-semibold text-ink-500">{f.from}</div>
            </div>
            <div className="flex flex-1 flex-col items-center px-1">
              <span className="text-[11px] text-ink-500">{duration(f.durationMin)}</span>
              <div className="relative my-1 h-px w-full bg-ink-300">
                <Plane size={12} className="absolute -top-1.5 right-0 rotate-90 text-ink-500" />
                {f.stops > 0 && <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full border-2 border-paper bg-sol-500" />}
              </div>
              <span className={`text-[11px] font-semibold ${f.stops ? 'text-sol-600' : 'text-emerald-600'}`}>
                {f.stops ? `${f.stops} escala${f.stops > 1 ? 's' : ''} · ${f.segments.slice(0, -1).map((s) => s.to).join(', ')}` : 'Directo'}
              </span>
            </div>
            <div className="text-right">
              <div className={`text-xl font-bold tabular-nums ${late ? 'text-rose-600' : ''}`}>
                {time(f.arrival)}
                {nextDay && <sup className="ml-0.5 text-xs text-rose-600">+1</sup>}
              </div>
              <div className="text-xs font-semibold text-ink-500">{f.to}</div>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5 border-l border-dashed border-ink-100 pl-3">
          <div className="text-lg font-extrabold tabular-nums text-ink-900">{money(f.price, f.currency)}</div>
          <SourceBadge provider={f.provider} />
          <div className="mt-1 flex gap-1.5">
            <button className="btn-outline px-2.5 py-1.5 text-xs" onClick={() => setBuy(true)} title="Opciones para comprar">
              <ShoppingBag size={14} /> Comprar
            </button>
            {onSelect && (
              <button className={`${selected ? 'btn-primary' : 'btn-outline'} px-2.5 py-1.5 text-xs`} onClick={onSelect}>
                {selected ? <><Check size={14} /> Elegido</> : 'Elegir'}
              </button>
            )}
          </div>
        </div>
      </div>
      {f.segments.some((s) => s.flightNumber) && (
        <div className="mt-2 text-[11px] text-ink-500">Vuelo {f.segments.map((s) => s.flightNumber).filter(Boolean).join(' + ')}</div>
      )}
      <BuyModal open={buy} onClose={() => setBuy(false)} f={f} />
    </div>
  );
}

export function BuyModal({ open, onClose, f, returnDate }: { open: boolean; onClose: () => void; f: FlightOption; returnDate?: string }) {
  const [opts, setOpts] = useState<Awaited<ReturnType<typeof api.bookingOptions>> | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const q = { from: f.from, to: f.to, date: f.date, returnDate };
  const links = bookingLinks(q, f.airlines);

  const loadSellers = async () => {
    if (!f.bookingToken) return;
    setLoading(true);
    setErr(null);
    try {
      setOpts(await api.bookingOptions(f.bookingToken, f.from, f.to, f.date));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="¿Dónde lo saco?">
      <div className="mb-4 rounded-xl bg-celeste-50 p-3 text-sm">
        <div className="flex items-center gap-2 font-semibold">
          {f.from} <ArrowRight size={14} /> {f.to} · {dayLabel(f.date)} · {time(f.departure)}
        </div>
        <div className="text-ink-500">
          {f.airlines.join(', ')} · {money(f.price)} por persona
          {f.segments[0]?.flightNumber && <> · vuelo <b>{f.segments.map((s) => s.flightNumber).join(' + ')}</b></>}
        </div>
      </div>

      {f.bookingUrl && (
        <a href={f.bookingUrl} target="_blank" rel="noopener noreferrer" className="btn-primary mb-3 w-full">
          Ir a la oferta exacta <ExternalLink size={16} />
        </a>
      )}

      {f.bookingToken && (
        <div className="mb-4">
          {!opts && (
            <button className="btn-sun w-full" onClick={loadSellers} disabled={loading}>
              {loading ? <Loader2 size={16} className="animate-spin" /> : <ShoppingBag size={16} />} Ver vendedores de este vuelo exacto
            </button>
          )}
          {err && <p className="mt-2 text-sm text-rose-600">{err}</p>}
          {opts && (
            <ul className="space-y-2">
              {opts.length === 0 && <li className="text-sm text-ink-500">Google no devolvió vendedores para este vuelo.</li>}
              {opts.map((o, i) => (
                <li key={i}>
                  {o.postData ? (
                    <form action={o.url} method="POST" target="_blank" className="contents">
                      {[...new URLSearchParams(o.postData)].map(([k, v]) => (
                        <input key={k} type="hidden" name={k} value={v} />
                      ))}
                      <button className="btn-outline w-full justify-between">
                        <span>{o.seller}</span>
                        <span className="flex items-center gap-2">{money(o.price)} <ExternalLink size={14} /></span>
                      </button>
                    </form>
                  ) : (
                    <a className="btn-outline w-full justify-between" href={o.url} target="_blank" rel="noopener noreferrer">
                      <span>{o.seller}</span>
                      <span className="flex items-center gap-2">{money(o.price)} <ExternalLink size={14} /></span>
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <p className="label">Búsqueda precargada en</p>
      <div className="grid grid-cols-2 gap-2">
        {links.map((l) => (
          <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className={`rounded-xl border p-2.5 text-sm transition hover:border-celeste-300 hover:bg-celeste-50 ${l.kind === 'aerolinea' ? 'col-span-2 border-celeste-200 bg-celeste-50/50' : 'border-ink-100'}`}>
            <span className="flex items-center justify-between font-semibold">
              {l.label} <ExternalLink size={13} className="text-ink-300" />
            </span>
            {l.hint && <span className="text-xs text-ink-500">{l.hint}</span>}
          </a>
        ))}
      </div>
      <p className="mt-3 text-xs text-ink-500">
        Tip: comprar directo en la aerolínea suele facilitar cambios y reclamos. Las agencias a veces ofrecen cuotas sin interés con bancos argentinos.
      </p>
    </Modal>
  );
}
