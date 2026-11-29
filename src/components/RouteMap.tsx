import { useEffect, useMemo } from 'react';
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { airportByIata } from '../../shared/airports';
import type { Trip } from '../../shared/types';
import { STANDALONE } from '../lib/env';
import { useThemeMode } from '../lib/theme-mode';
import L from 'leaflet';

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

  const { dark } = useThemeMode();
  if (!dest) return null;
  return (
    <div style={{ height }} className="overflow-hidden rounded-2xl">
      <MapContainer center={[-38, -64]} zoom={4} minZoom={3} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }} attributionControl>
        {!STANDALONE && <TileLayer
          key={dark ? 'dark' : 'light'}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>'
          url={dark ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'}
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
        <FlyingPlanes routes={origins.map((o) => airportByIata(o.iata)).filter((a) => a && !trip.destinations.includes(a.iata)).map((a) => arc([a!.lat, a!.lon], [dest.lat, dest.lon]))} />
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

/** Avioncitos que recorren cada ruta en loop, girando según la dirección del vuelo. */
function FlyingPlanes({ routes }: { routes: [number, number][][] }) {
  const map = useMap();
  const key = routes.map((r) => r[0].join(',')).join('|');
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !routes.length) return;
    const markers = routes.map(() => L.marker(routes[0][0], { interactive: false, keyboard: false, icon: L.divIcon({ className: '', html: '<div class="plane-marker">✈️</div>', iconSize: [20, 20], iconAnchor: [10, 10] }) }).addTo(map));
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      routes.forEach((pts, i) => {
        const period = 7000 + i * 900;
        const phase = ((((now - t0) / period + i * 0.37) % 1) + 1) % 1; // siempre entre 0 y 1
        const t = phase * (pts.length - 1);
        const k = Math.max(0, Math.min(pts.length - 2, Math.floor(t)));
        const f = t - k;
        const a = pts[k];
        const b = pts[k + 1];
        const pos: [number, number] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        markers[i].setLatLng(pos);
        const pa = map.latLngToLayerPoint(a);
        const pb = map.latLngToLayerPoint(b);
        const angle = (Math.atan2(pb.y - pa.y, pb.x - pa.x) * 180) / Math.PI + 45; // el emoji ✈️ apunta a 45°
        const el = markers[i].getElement()?.firstElementChild as HTMLElement | null;
        if (el) el.style.transform = `rotate(${angle}deg)`;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      markers.forEach((m) => m.remove());
    };
  }, [key, map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
