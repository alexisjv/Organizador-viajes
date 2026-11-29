import { useState } from 'react';
import { ArrowRight, Pencil, Share2, Trash2, UserPlus } from 'lucide-react';
import { nanoid } from 'nanoid';
import { airportByIata, distanceKm } from '../../../shared/airports';
import { isLocal } from '../../../shared/matching';
import type { Participant } from '../../../shared/types';
import { RouteMap } from '../../components/RouteMap';
import { AirportSelect, Avatar, Modal } from '../../components/ui';
import { money } from '../../lib/format';
import type { TabProps } from '../TripPage';

export function GroupTab({ trip, act, me, onJoin, onInvite, goTo }: TabProps & { onJoin: () => void; onInvite: () => void }) {
  const [editing, setEditing] = useState<Participant | null>(null);
  const [adding, setAdding] = useState(false);
  const dest = airportByIata(trip.destinations[0])!;
  const sorted = [...trip.participants].sort((a, b) => distanceKm(b.origin, dest.iata) - distanceKm(a.origin, dest.iata));
  const cities = new Set(trip.participants.map((p) => airportByIata(p.origin)?.city)).size;

  return (
    <div className="grid gap-5 md:grid-cols-[1fr_1.1fr] [&>*]:min-w-0">
      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-extrabold">¿Quiénes van?</h2>
          <p className="text-ink-500">
            {trip.participants.length
              ? `${trip.participants.length} ${trip.participants.length === 1 ? 'persona' : 'personas'} desde ${cities} ${cities === 1 ? 'ciudad' : 'ciudades'} distintas.`
              : 'Invitá al grupo: cada uno carga desde dónde sale.'}
          </p>
        </div>

        <ul className="card divide-y divide-ink-100 overflow-hidden">
          {sorted.map((p) => {
            const a = airportByIata(p.origin);
            const local = isLocal(p, trip);
            return (
              <li key={p.id}>
                <button onClick={() => setEditing(p)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-ink-50">
                  <Avatar p={p} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 font-bold">
                      {p.name}
                      {p.id === me?.id && <span className="chip bg-[var(--t-soft)] text-[var(--t-ink)]">vos</span>}
                    </span>
                    <span className="block truncate text-sm text-ink-500">
                      {local ? `🏠 Vive en ${a?.city}` : `✈️ Sale de ${a?.city}`}
                      {p.budget ? ` · hasta ${money(p.budget)}` : ''}
                      {p.unavailable.length ? ` · no puede ${p.unavailable.length} días` : ''}
                    </span>
                  </span>
                  <Pencil size={15} className="text-ink-300" />
                </button>
              </li>
            );
          })}
          {!trip.participants.length && (
            <li className="px-4 py-8 text-center">
              <div className="mb-2 text-4xl">👋</div>
              <p className="font-semibold">Todavía no hay nadie</p>
              <button className="btn-primary mt-3" onClick={onJoin}>Sumarme primero</button>
            </li>
          )}
        </ul>

        <div className="grid grid-cols-2 gap-2">
          <button className="btn-outline py-3" onClick={onInvite}><Share2 size={16} /> Invitar por link</button>
          <button className="btn-outline py-3" onClick={() => setAdding(true)}><UserPlus size={16} /> Agregar a mano</button>
        </div>

        {trip.participants.length > 0 && (
          <button className="btn-primary w-full py-3.5 text-base" onClick={() => goTo('fechas')}>
            Ver qué fechas nos convienen <ArrowRight size={18} />
          </button>
        )}
      </section>

      <section className="card order-first overflow-hidden p-1.5 md:order-none">
        <RouteMap trip={trip} height={trip.participants.length ? 420 : 260} />
      </section>

      <PersonModal
        open={adding}
        title="Agregar a alguien"
        onClose={() => setAdding(false)}
        onSave={async (v) => {
          await act({ type: 'addParticipant', participant: { id: nanoid(8), ...v } });
          setAdding(false);
        }}
      />
      {editing && (
        <PersonModal
          open
          title={editing.name}
          initial={editing}
          onClose={() => setEditing(null)}
          onSave={async (v) => {
            await act({ type: 'updateParticipant', id: editing.id, patch: v });
            setEditing(null);
          }}
          onRemove={async () => {
            await act({ type: 'removeParticipant', id: editing.id });
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function PersonModal({ open, title, initial, onClose, onSave, onRemove }: { open: boolean; title: string; initial?: Participant; onClose: () => void; onSave: (v: { name: string; origin: string; budget?: number }) => Promise<void>; onRemove?: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [origin, setOrigin] = useState(initial?.origin ?? '');
  const [budget, setBudget] = useState(initial?.budget ? String(initial.budget) : '');
  const [sure, setSure] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim() || !origin) return;
          await onSave({ name: name.trim(), origin, budget: budget ? Number(budget.replace(/\D/g, '')) : undefined });
          if (!initial) { setName(''); setOrigin(''); setBudget(''); }
        }}
      >
        <div>
          <label className="label" htmlFor="p-name">Nombre</label>
          <input id="p-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </div>
        <div>
          <span className="label">Sale desde</span>
          <AirportSelect value={origin} onChange={setOrigin} />
        </div>
        <div>
          <label className="label" htmlFor="p-budget">Tope para ida y vuelta <span className="font-normal text-ink-500">(opcional)</span></label>
          <input id="p-budget" className="input" inputMode="numeric" placeholder="Ej: 250000" value={budget} onChange={(e) => setBudget(e.target.value)} />
        </div>
        <div className="flex gap-2 pt-1">
          {onRemove && (
            <button type="button" className={`btn ${sure ? 'bg-rose-600 text-white' : 'text-rose-600 hover:bg-rose-50'}`} onClick={() => (sure ? onRemove() : setSure(true))}>
              <Trash2 size={16} /> {sure ? '¿Seguro?' : 'Quitar'}
            </button>
          )}
          <button className="btn-primary flex-1" disabled={!name.trim() || !origin}>Guardar</button>
        </div>
      </form>
    </Modal>
  );
}
