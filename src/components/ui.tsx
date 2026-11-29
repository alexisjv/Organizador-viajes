import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Copy, X } from 'lucide-react';
import { AIRPORTS, PROVINCES, airportByIata, type Airport } from '../../shared/airports';
import type { Participant, ProviderId } from '../../shared/types';

export function Avatar({ p, size = 32, ring }: { p: Pick<Participant, 'name' | 'color'>; size?: number; ring?: boolean }) {
  const initials = p.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ${ring ? 'ring-2 ring-paper' : ''}`}
      style={{ width: size, height: size, background: p.color, fontSize: size * 0.38 }}
      title={p.name}
    >
      {initials || '?'}
    </span>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-ink-900/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        className={`card w-full animate-pop rounded-b-none p-5 sm:rounded-2xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'} max-h-[90vh] overflow-y-auto`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal
        aria-label={title}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold">{title}</h3>
          <button className="btn-ghost -mr-2 p-2" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Selector de aeropuerto con búsqueda por ciudad, provincia o código IATA. */
export function AirportSelect({ value, onChange, placeholder = 'Ciudad o aeropuerto', exclude = [] }: { value?: string; onChange: (iata: string) => void; placeholder?: string; exclude?: string[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, []);
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const list = AIRPORTS.filter((a) => !exclude.includes(a.iata) && norm(`${a.city} ${a.province} ${a.iata} ${a.name}`).includes(norm(q)));
  const sel = value ? airportByIata(value) : undefined;
  return (
    <div className="relative" ref={ref}>
      <button type="button" className="input flex items-center justify-between text-left" onClick={() => setOpen((o) => !o)}>
        {sel ? (
          <span className="truncate">
            <b>{sel.city}</b> <span className="text-ink-500">· {sel.province}</span>
          </span>
        ) : (
          <span className="text-ink-300">{placeholder}</span>
        )}
        <span className="flex items-center gap-2">
          {sel && <span className="chip bg-celeste-50 text-celeste-700">{sel.iata}</span>}
          <ChevronDown size={16} className="text-ink-300" />
        </span>
      </button>
      {open && (
        <div className="absolute z-50 mt-1 w-full animate-pop overflow-hidden rounded-xl border border-ink-100 bg-paper shadow-lift">
          <input autoFocus className="w-full border-b border-ink-100 px-3.5 py-2.5 text-sm outline-none" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul className="scrollbar-thin max-h-64 overflow-y-auto py-1">
            {list.map((a: Airport) => (
              <li key={a.iata}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between px-3.5 py-2 text-left text-sm hover:bg-celeste-50"
                  onClick={() => {
                    onChange(a.iata);
                    setOpen(false);
                    setQ('');
                  }}
                >
                  <span>
                    <b>{a.city}</b> <span className="text-ink-500">· {a.province}</span>
                    <span className="block text-xs text-ink-300">{a.name}</span>
                  </span>
                  <span className="font-mono text-xs font-bold text-ink-500">{a.iata}</span>
                </button>
              </li>
            ))}
            {!list.length && <li className="px-3.5 py-3 text-sm text-ink-500">Sin resultados</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ProvinceSelect({ value, onChange }: { value: string; onChange: (p: string) => void }) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Elegí una provincia…</option>
      {PROVINCES.map((p) => (
        <option key={p} value={p}>{p}</option>
      ))}
    </select>
  );
}

const PROVIDER_STYLE: Record<ProviderId, { label: string; cls: string }> = {
  serpapi: { label: 'Google Flights · en vivo', cls: 'bg-emerald-50 text-emerald-700' },
  duffel: { label: 'Duffel · en vivo', cls: 'bg-emerald-50 text-emerald-700' },
  travelpayouts: { label: 'Aviasales · precio reciente', cls: 'bg-sky-50 text-sky-700' },
  demo: { label: 'Estimado (demo)', cls: 'bg-amber-50 text-amber-700' },
};
export function SourceBadge({ provider }: { provider: ProviderId }) {
  const s = PROVIDER_STYLE[provider];
  return <span className={`chip ${s.cls}`}>{s.label}</span>;
}

export function CopyButton({ text, label = 'Copiar', className = 'btn-outline' }: { text: string; label?: string; className?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          const ta = Object.assign(document.createElement('textarea'), { value: text });
          document.body.append(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        setOk(true);
        setTimeout(() => setOk(false), 1600);
      }}
    >
      {ok ? <Check size={16} /> : <Copy size={16} />} {ok ? '¡Copiado!' : label}
    </button>
  );
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-celeste-50 text-celeste-600">{icon}</div>
      <h3 className="text-lg font-bold">{title}</h3>
      <div className="mt-1 max-w-md text-sm text-ink-500">{children}</div>
    </div>
  );
}
