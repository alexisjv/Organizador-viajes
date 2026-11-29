import { useEffect, useMemo } from 'react';
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { airportByIata } from '../../shared/airports';
import type { Trip } from '../../shared/types';
import { STANDALONE } from '../lib/env';

/** Arco suave entre dos puntos (bezier cuadrática) para que las rutas se vean como vuelos. */
function arc(a: [number, number], b: [number, number], bend = 0.18): [number, number][] {
  const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const dx = b[1] - a[1];
  const dy = b[0] - a[0];
  const ctrl: [number, number] = [mid[0] - dx * bend, mid[1] + dy * bend];
  const pts: [number, number][] = [];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    pts.push([
      (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * ctrl[0] + t ** 2 * b[0],
      (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * ctrl[1] + t ** 2 * b[1],
    ]);
  }
  return pts;
}

export function RouteMap({ trip, height = 420 }: { trip: Trip; height?: number }) {
  const dest = airportByIata(trip.destinations[0]);
  const origins = useMemo(() => {
    const m = new Map<string, { iata: string; people: Trip['participants'] }>();
    for (const p of trip.participants) {
      const e = m.get(p.origin) ?? { iata: p.origin, people: [] };
      e.people.push(p);
      m.set(p.origin, e);
    }
    return [...m.values()];
  }, [trip.participants]);

  if (!dest) return null;
  return (
    <div style={{ height }} className="overflow-hidden rounded-2xl">
      <MapContainer center={[-38, -64]} zoom={4} minZoom={3} scrollWheelZoom={false} style={{ height: '100%', width: '100%', background: STANDALONE ? '#e6f2fb' : undefined }} attributionControl>
        {!STANDALONE && <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
        />}
        {origins.map((o) => {
          const a = airportByIata(o.iata);
          if (!a || trip.destinations.includes(o.iata)) return null;
          const color = o.people[0].color;
          return (
            <Polyline key={`l-${o.iata}`} positions={arc([a.lat, a.lon], [dest.lat, dest.lon])} pathOptions={{ color, weight: 3, opacity: 0.85, dashArray: '6 6' }} />
          );
        })}
        {origins.map((o) => {
          const a = airportByIata(o.iata);
          if (!a) return null;
          return (
            <CircleMarker key={`m-${o.iata}`} center={[a.lat, a.lon]} radius={7 + o.people.length * 1.5} pathOptions={{ color: '#fff', weight: 2, fillColor: o.people[0].color, fillOpacity: 1 }}>
              <Tooltip direction="top" offset={[0, -6]} permanent={origins.length <= 6}>
                <b>{a.city}</b> · {o.people.map((p) => p.name.split(' ')[0]).join(', ')}
              </Tooltip>
            </CircleMarker>
          );
        })}
        <FitBounds points={[[dest.lat, dest.lon], ...origins.map((o) => airportByIata(o.iata)).filter(Boolean).map((a) => [a!.lat, a!.lon] as [number, number])]} />
        <CircleMarker center={[dest.lat, dest.lon]} radius={12} pathOptions={{ color: '#fff', weight: 3, fillColor: '#f5a623', fillOpacity: 1 }}>
          <Tooltip direction="right" offset={[10, 0]} permanent>
            <b>📍 {dest.city}</b>
          </Tooltip>
        </CircleMarker>
      </MapContainer>
    </div>
  );
}

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  const key = points.map((p) => p.join(',')).join('|');
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [50, 50], maxZoom: 7 });
    else map.setView(points[0], 6);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
