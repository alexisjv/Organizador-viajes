// Aeropuertos comerciales de Argentina con vuelos regulares de cabotaje, agrupados por provincia.
// Códigos IATA oficiales. Coordenadas aproximadas (para el mapa).

export interface Airport {
  iata: string;
  city: string;
  name: string;
  province: string;
  lat: number;
  lon: number;
}

export const AIRPORTS: Airport[] = [
  { iata: 'AEP', city: 'Buenos Aires', name: 'Aeroparque Jorge Newbery', province: 'Ciudad de Buenos Aires', lat: -34.558, lon: -58.416 },
  { iata: 'EZE', city: 'Buenos Aires', name: 'Ezeiza Ministro Pistarini', province: 'Buenos Aires', lat: -34.822, lon: -58.536 },
  { iata: 'MDQ', city: 'Mar del Plata', name: 'Astor Piazzolla', province: 'Buenos Aires', lat: -37.934, lon: -57.573 },
  { iata: 'BHI', city: 'Bahía Blanca', name: 'Comandante Espora', province: 'Buenos Aires', lat: -38.725, lon: -62.169 },
  { iata: 'COR', city: 'Córdoba', name: 'Ing. Ambrosio Taravella', province: 'Córdoba', lat: -31.316, lon: -64.208 },
  { iata: 'RCU', city: 'Río Cuarto', name: 'Las Higueras', province: 'Córdoba', lat: -33.085, lon: -64.261 },
  { iata: 'ROS', city: 'Rosario', name: 'Islas Malvinas', province: 'Santa Fe', lat: -32.904, lon: -60.785 },
  { iata: 'SFN', city: 'Santa Fe', name: 'Sauce Viejo', province: 'Santa Fe', lat: -31.712, lon: -60.811 },
  { iata: 'PRA', city: 'Paraná', name: 'General Urquiza', province: 'Entre Ríos', lat: -31.795, lon: -60.48 },
  { iata: 'MDZ', city: 'Mendoza', name: 'El Plumerillo', province: 'Mendoza', lat: -32.832, lon: -68.793 },
  { iata: 'AFA', city: 'San Rafael', name: 'Santiago Germanó', province: 'Mendoza', lat: -34.588, lon: -68.403 },
  { iata: 'UAQ', city: 'San Juan', name: 'Domingo F. Sarmiento', province: 'San Juan', lat: -31.572, lon: -68.418 },
  { iata: 'LUQ', city: 'San Luis', name: 'Brigadier Mayor C. Ruiz Moreno', province: 'San Luis', lat: -33.273, lon: -66.356 },
  { iata: 'IRJ', city: 'La Rioja', name: 'Capitán Vicente Almandos Almonacid', province: 'La Rioja', lat: -29.382, lon: -66.796 },
  { iata: 'CTC', city: 'Catamarca', name: 'Coronel Felipe Varela', province: 'Catamarca', lat: -28.593, lon: -65.751 },
  { iata: 'TUC', city: 'San Miguel de Tucumán', name: 'Benjamín Matienzo', province: 'Tucumán', lat: -26.841, lon: -65.105 },
  { iata: 'SDE', city: 'Santiago del Estero', name: 'Madre de Ciudades', province: 'Santiago del Estero', lat: -27.766, lon: -64.31 },
  { iata: 'RHD', city: 'Termas de Río Hondo', name: 'Termas de Río Hondo', province: 'Santiago del Estero', lat: -27.497, lon: -64.936 },
  { iata: 'SLA', city: 'Salta', name: 'Martín Miguel de Güemes', province: 'Salta', lat: -24.856, lon: -65.486 },
  { iata: 'JUJ', city: 'San Salvador de Jujuy', name: 'Gobernador Horacio Guzmán', province: 'Jujuy', lat: -24.393, lon: -65.098 },
  { iata: 'RES', city: 'Resistencia', name: 'Resistencia', province: 'Chaco', lat: -27.45, lon: -59.056 },
  { iata: 'CNQ', city: 'Corrientes', name: 'Doctor Fernando Piragine Niveyro', province: 'Corrientes', lat: -27.446, lon: -58.762 },
  { iata: 'FMA', city: 'Formosa', name: 'El Pucú', province: 'Formosa', lat: -26.213, lon: -58.228 },
  { iata: 'PSS', city: 'Posadas', name: 'Libertador Gral. José de San Martín', province: 'Misiones', lat: -27.386, lon: -55.971 },
  { iata: 'IGR', city: 'Puerto Iguazú', name: 'Cataratas del Iguazú', province: 'Misiones', lat: -25.737, lon: -54.473 },
  { iata: 'RSA', city: 'Santa Rosa', name: 'Santa Rosa', province: 'La Pampa', lat: -36.588, lon: -64.276 },
  { iata: 'NQN', city: 'Neuquén', name: 'Presidente Perón', province: 'Neuquén', lat: -38.949, lon: -68.156 },
  { iata: 'CPC', city: 'San Martín de los Andes', name: 'Aviador Carlos Campos (Chapelco)', province: 'Neuquén', lat: -40.075, lon: -71.137 },
  { iata: 'BRC', city: 'San Carlos de Bariloche', name: 'Teniente Luis Candelaria', province: 'Río Negro', lat: -41.151, lon: -71.158 },
  { iata: 'VDM', city: 'Viedma', name: 'Gobernador Castello', province: 'Río Negro', lat: -40.869, lon: -63.0 },
  { iata: 'REL', city: 'Trelew', name: 'Almirante Marcos A. Zar', province: 'Chubut', lat: -43.211, lon: -65.27 },
  { iata: 'PMY', city: 'Puerto Madryn', name: 'El Tehuelche', province: 'Chubut', lat: -42.759, lon: -65.103 },
  { iata: 'CRD', city: 'Comodoro Rivadavia', name: 'General Enrique Mosconi', province: 'Chubut', lat: -45.785, lon: -67.466 },
  { iata: 'EQS', city: 'Esquel', name: 'Brigadier General Antonio Parodi', province: 'Chubut', lat: -42.908, lon: -71.139 },
  { iata: 'FTE', city: 'El Calafate', name: 'Comandante Armando Tola', province: 'Santa Cruz', lat: -50.28, lon: -72.053 },
  { iata: 'RGL', city: 'Río Gallegos', name: 'Piloto Civil Norberto Fernández', province: 'Santa Cruz', lat: -51.609, lon: -69.313 },
  { iata: 'USH', city: 'Ushuaia', name: 'Malvinas Argentinas', province: 'Tierra del Fuego', lat: -54.843, lon: -68.296 },
  { iata: 'RGA', city: 'Río Grande', name: 'Gobernador Ramón Trejo Noel', province: 'Tierra del Fuego', lat: -53.778, lon: -67.75 },
];

export const PROVINCES = Array.from(new Set(AIRPORTS.map((a) => a.province))).sort((a, b) =>
  a.localeCompare(b, 'es'),
);

export const airportByIata = (iata: string) => AIRPORTS.find((a) => a.iata === iata.toUpperCase());

export const airportsOfProvince = (province: string) => AIRPORTS.filter((a) => a.province === province);

export function airportLabel(iata: string) {
  const a = airportByIata(iata);
  return a ? `${a.city} (${a.iata})` : iata;
}

/** Distancia ortodrómica en km (para estimaciones del modo demo y orden del mapa). */
export function distanceKm(a: string, b: string) {
  const A = airportByIata(a);
  const B = airportByIata(b);
  if (!A || !B) return 1000;
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(B.lat - A.lat);
  const dLon = toRad(B.lon - A.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(A.lat)) * Math.cos(toRad(B.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Los dos aeropuertos porteños se tratan como uno solo a la hora de buscar ("BUE"). */
export const BUENOS_AIRES_GROUP = ['AEP', 'EZE'];
