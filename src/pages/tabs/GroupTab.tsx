import { useState } from 'react';
import { Pencil, Plane, Trash2, UserPlus, Wallet } from 'lucide-react';
import { nanoid } from 'nanoid';
import { airportByIata, distanceKm } from '../../../shared/airports';
import { isLocal } from '../../../shared/matching';
import type { Participant } from '../../../shared/types';
import { RouteMap } from '../../components/RouteMap';
import { AirportSelect, Avatar, Empty, Modal } from '../../components/ui';
import { money } from '../../lib/format';
import type { TabProps } from '../TripPage';

const STATUS: Record<Participant['status'], { label: string; cls: string }> = {
  buscando: { label: 'Buscando', cls: 'bg-ink-100 text-ink-700' },
  elegido: { label: 'Vuelo elegido', cls: 'bg-sol-300/40 text-sol-600' },
  comprado: { label: 'Pasaje comprado', cls: 'bg-emerald-50 text-emerald-700' },
};

export function GroupTab({ trip, act, me, onJoin, goTo }: TabProps & { onJoin: () => void }) {
  const [editing, setEditing] = useState<Participant | null>(null);
  const [adding, setAdding] = useState(false);
  const dest = airportByIata(trip.destinations[0])!;
  const sorted = [...trip.participants].sort((a, b) => distanceKm(b.origin, dest.iata) - distanceKm(a.origin, dest.iata));

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
      <div className="card p-2">
        {trip.participants.length ? (
          <RouteMap trip={trip} height={460} />
        ) : (
          <div className="grid h-[460px] place-items-center rounded-xl bg-gradient-to-b from-celeste-50 to-white text-center">
            <div>
              <div className="mb-2 text-5xl">🗺️</div>
              <p className="font-semibold">Cuando se sume gente, vas a ver sus rutas acá</p>
              <button className="btn-primary mt-4" onClick={onJoin}>Sumarme primero</button>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{trip.participants.length} {trip.participants.length === 1 ? 'viajero' : 'viajeros'}</h2>
          <button className="btn-outline py-2" onClick={() => setAdding(true)}>
            <UserPlus size={16} /> Agregar
          </button>
        </div>
        {!trip.participants.length && (
          <Empty icon={<UserPlus />} title="Todavía no hay nadie">
            Compartí el link del viaje o agregá a tus compañeros a mano con su ciudad de origen.
          </Empty>
        )}
        {sorted.map((p) => {
          const a = airportByIata(p.origin);
          const local = isLocal(p, trip);
          return (
            <div key={p.id} className={`card flex items-center gap-3 p-3.5 ${p.id === me?.id ? 'ring-2 ring-celeste-200' : ''}`}>
              <Avatar p={p} size={42} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-semibold">{p.name}</span>
                  {p.id === me?.id && <span className="chip bg-celeste-50 text-celeste-700">vos</span>}
                </div>
                <div className="text-sm text-ink-500">
                  {a?.city}, {a?.province} {local ? '· vive en el destino' : `· ${Math.round(distanceKm(p.origin, dest.iata)).toLocaleString('es-AR')} km`}
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <span className={`chip ${STATUS[p.status].cls}`}>{STATUS[p.status].label}</span>
                  {p.budget ? <span className="chip bg-ink-50 text-ink-700"><Wallet size={11} /> hasta {money(p.budget)}</span> : null}
                  {p.unavailable.length > 0 && <span className="chip bg-rose-50 text-rose-700">{p.unavailable.length} días no puede</span>}
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <button className="btn-ghost p-2" onClick={() => setEditing(p)} aria-label="Editar"><Pencil size={15} /></button>
              </div>
            </div>
          );
        })}
        {trip.participants.length > 0 && (
          <button className="btn-primary w-full" onClick={() => goTo('fechas')}>
            <Plane size={16} /> Ver qué fechas nos convienen
          </button>
        )}
      </div>

      <PersonModal
        open={adding}
        title="Agregar viajero"
        onClose={() => setAdding(false)}
        onSave={async (v) => {
          await act({ type: 'addParticipant', participant: { id: nanoid(8), ...v } });
          setAdding(false);
        }}
      />
      {editing && (
        <PersonModal
          open
          title={`Editar a ${editing.name}`}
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
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim() || !origin) return;
          await onSave({ name: name.trim(), origin, budget: budget ? Number(budget.replace(/\D/g, '')) : undefined });
          if (!initial) { setName(''); setOrigin(''); setBudget(''); }
        }}
      >
        <div>
          <label className="label">Nombre</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </div>
        <div>
          <label className="label">Sale desde</label>
          <AirportSelect value={origin} onChange={setOrigin} />
        </div>
        <div>
          <label className="label">Presupuesto máximo ida + vuelta (opcional)</label>
          <input className="input" inputMode="numeric" placeholder="Ej: 250000" value={budget} onChange={(e) => setBudget(e.target.value)} />
        </div>
        <div className="flex gap-2 pt-2">
          {onRemove && (
            <button type="button" className={`btn ${sure ? 'bg-rose-600 text-white hover:bg-rose-700' : 'text-rose-600 hover:bg-rose-50'}`} onClick={() => (sure ? onRemove() : setSure(true))}>
              <Trash2 size={16} /> {sure ? '¿Seguro? Quitar' : 'Quitar'}
            </button>
          )}
          <button className="btn-primary flex-1" disabled={!name.trim() || !origin}>Guardar</button>
        </div>
      </form>
    </Modal>
  );
}
