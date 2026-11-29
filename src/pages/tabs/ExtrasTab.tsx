import { useState } from 'react';
import { ArrowRight, CalendarPlus, Plus, Settings, Trash2, Wallet } from 'lucide-react';
import { STANDALONE } from '../../lib/env';
import { buildIcs, download } from '../../lib/exporters';
import { nanoid } from 'nanoid';
import { airportsOfProvince } from '../../../shared/airports';
import { settle } from '../../../shared/matching';
import { Avatar, ProvinceSelect } from '../../components/ui';
import { money } from '../../lib/format';
import type { TabProps } from '../TripPage';

export function ExtrasTab({ trip, act, me }: TabProps) {
  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-extrabold">Más cosas del viaje</h2>
      <div className="grid items-start gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="space-y-5">
          <Expenses trip={trip} act={act} me={me} />
          {!STANDALONE && <CalendarExport trip={trip} me={me} />}
        </div>
        <div className="space-y-5">
          <Checklist trip={trip} act={act} />
          <TripSettings trip={trip} act={act} />
        </div>
      </div>
    </div>
  );
}

function CalendarExport({ trip, me }: Pick<TabProps, 'trip' | 'me'>) {
  const has = trip.participants.some((p) => p.chosen?.ida || p.chosen?.vuelta);
  return (
    <section id="sec-calendario" className="card scroll-mt-6 p-5">
      <h3 className="flex items-center gap-2 text-lg font-bold"><CalendarPlus size={18} className="text-[var(--t-from)]" /> Agendar los vuelos</h3>
      <p className="mb-3 text-sm text-ink-500">{has ? 'Bajá un archivo para Google Calendar, Outlook o el iPhone.' : 'Cuando elijan vuelos, los podés agregar al calendario.'}</p>
      <div className="flex flex-wrap gap-2">
        {me && (me.chosen?.ida || me.chosen?.vuelta) && <button className="btn-outline" onClick={() => download(`vuelos-${me.name}.ics`, buildIcs(trip, [me]))}>Mis vuelos</button>}
        <button className="btn-outline" disabled={!has} onClick={() => download(`${trip.name}.ics`, buildIcs(trip, trip.participants))}>Los de todo el grupo</button>
      </div>
    </section>
  );
}

function Expenses({ trip, act, me }: Pick<TabProps, 'trip' | 'act' | 'me'>) {
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState(me?.id ?? trip.participants[0]?.id ?? '');
  const transfers = settle(trip);
  const name = (id: string) => trip.participants.find((p) => p.id === id);
  const total = trip.expenses.reduce((a, e) => a + e.amount, 0);

  return (
    <section id="sec-gastos" className="card scroll-mt-6 p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold"><Wallet size={18} className="text-[var(--t-from)]" /> Gastos compartidos</h2>
      <p className="mb-4 text-sm text-ink-500">Alojamiento, auto, comidas… anotá quién pagó y te decimos quién le debe a quién.</p>
      {trip.participants.length === 0 ? (
        <p className="text-sm text-ink-500">Sumá gente al viaje primero.</p>
      ) : (
        <form
          className="mb-4 grid grid-cols-[1fr_120px] gap-2 sm:grid-cols-[1fr_120px_140px_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(amount.replace(/\D/g, ''));
            if (!desc.trim() || !n || !paidBy) return;
            act({ type: 'addExpense', expense: { id: nanoid(8), description: desc.trim(), amount: n, paidBy, splitAmong: [] } });
            setDesc('');
            setAmount('');
          }}
        >
          <input className="input" placeholder="Ej: Cabaña 4 noches" value={desc} onChange={(e) => setDesc(e.target.value)} />
          <input className="input" inputMode="numeric" placeholder="$ monto" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <select className="input" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {trip.participants.map((p) => <option key={p.id} value={p.id}>Pagó {p.name.split(' ')[0]}</option>)}
          </select>
          <button className="btn-primary"><Plus size={16} /></button>
        </form>
      )}
      <ul className="divide-y divide-ink-100">
        {trip.expenses.map((e) => {
          const p = name(e.paidBy);
          return (
            <li key={e.id} className="flex items-center gap-3 py-2.5">
              {p && <Avatar p={p} size={28} />}
              <span className="flex-1 text-sm"><b>{e.description}</b><span className="block text-xs text-ink-500">pagó {p?.name} · se divide entre todos</span></span>
              <span className="font-semibold tabular-nums">{money(e.amount)}</span>
              <button className="btn-ghost p-1.5" onClick={() => act({ type: 'removeExpense', id: e.id })} aria-label="Borrar"><Trash2 size={14} /></button>
            </li>
          );
        })}
      </ul>
      {trip.expenses.length > 0 && (
        <div className="mt-4 rounded-xl bg-ink-50 p-4">
          <div className="mb-2 flex justify-between text-sm">
            <span className="font-semibold">Total {money(total)}</span>
            <span className="text-ink-500">{money(total / Math.max(1, trip.participants.length))} por persona</span>
          </div>
          {transfers.length === 0 ? (
            <p className="text-sm text-emerald-700">¡Están todos a mano! 🎉</p>
          ) : (
            <ul className="space-y-1.5">
              {transfers.map((t, i) => {
                const a = name(t.from);
                const b = name(t.to);
                return a && b ? (
                  <li key={i} className="flex items-center gap-2 text-sm">
                    <Avatar p={a} size={22} /> <b>{a.name.split(' ')[0]}</b> <ArrowRight size={14} className="text-ink-300" /> <Avatar p={b} size={22} /> <b>{b.name.split(' ')[0]}</b>
                    <span className="ml-auto font-semibold tabular-nums">{money(t.amount)}</span>
                  </li>
                ) : null;
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function Checklist({ trip, act }: Pick<TabProps, 'trip' | 'act'>) {
  const [text, setText] = useState('');
  const done = trip.checklist.filter((c) => c.done).length;
  return (
    <section id="sec-tareas" className="card scroll-mt-6 p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-bold">Checklist del viaje</h2>
        <span className="chip bg-[var(--t-soft)] text-[var(--t-ink)]">{done}/{trip.checklist.length}</span>
      </div>
      <ul className="space-y-1">
        {trip.checklist.map((c) => (
          <li key={c.id} className="group flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-ink-50">
            <input type="checkbox" className="h-4 w-4 accent-[var(--t-from)]" checked={c.done} onChange={() => act({ type: 'toggleChecklist', id: c.id })} />
            <span className={`flex-1 text-sm ${c.done ? 'text-ink-300 line-through' : ''}`}>{c.text}</span>
            <button className="opacity-0 transition group-hover:opacity-100" onClick={() => act({ type: 'removeChecklist', id: c.id })} aria-label="Borrar"><Trash2 size={14} className="text-ink-300" /></button>
          </li>
        ))}
      </ul>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; act({ type: 'addChecklist', item: { id: nanoid(6), text: text.trim(), done: false } }); setText(''); }}>
        <input className="input py-2" placeholder="Agregar tarea…" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn-outline py-2"><Plus size={16} /></button>
      </form>
    </section>
  );
}

function TripSettings({ trip, act }: Pick<TabProps, 'trip' | 'act'>) {
  const [f, setF] = useState({ name: trip.name, windowStart: trip.windowStart, windowEnd: trip.windowEnd, nights: trip.nights, flexibleNights: trip.flexibleNights, arrivalTarget: trip.arrivalTarget ?? '', destinationProvince: trip.destinationProvince, destinations: trip.destinations });
  const airports = airportsOfProvince(f.destinationProvince);
  return (
    <section id="sec-ajustes" className="card scroll-mt-6 p-5">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Settings size={18} className="text-[var(--t-from)]" /> Ajustes del viaje</h2>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (f.windowEnd <= f.windowStart || !f.destinations.length) return;
          act({ type: 'updateTrip', patch: { ...f, arrivalTarget: f.arrivalTarget || undefined } });
        }}
      >
        <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <ProvinceSelect value={f.destinationProvince} onChange={(p) => setF({ ...f, destinationProvince: p, destinations: airportsOfProvince(p).slice(0, 1).map((a) => a.iata) })} />
        <div className="flex flex-wrap gap-1.5">
          {airports.map((a) => {
            const on = f.destinations.includes(a.iata);
            return <button type="button" key={a.iata} onClick={() => setF({ ...f, destinations: on ? f.destinations.filter((x) => x !== a.iata) : [...f.destinations, a.iata] })} className={`chip border py-1 ${on ? 'border-celeste-500 bg-[var(--t-soft)] text-[var(--t-ink)]' : 'border-ink-100 text-ink-500'}`}>{a.city} ({a.iata})</button>;
          })}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label">Desde</label><input type="date" className="input" value={f.windowStart} onChange={(e) => setF({ ...f, windowStart: e.target.value })} /></div>
          <div><label className="label">Hasta</label><input type="date" className="input" value={f.windowEnd} onChange={(e) => setF({ ...f, windowEnd: e.target.value })} /></div>
          <div><label className="label">Noches</label><input type="number" min={1} className="input" value={f.nights} onChange={(e) => setF({ ...f, nights: +e.target.value })} /></div>
          <div><label className="label">Flexibilidad ±</label><input type="number" min={0} max={5} className="input" value={f.flexibleNights} onChange={(e) => setF({ ...f, flexibleNights: +e.target.value })} /></div>
          <div className="col-span-2"><label className="label">Llegar antes de</label><input type="time" className="input" value={f.arrivalTarget} onChange={(e) => setF({ ...f, arrivalTarget: e.target.value })} /></div>
        </div>
        <button className="btn-primary w-full">Guardar cambios</button>
      </form>
    </section>
  );
}
