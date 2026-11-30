export type ProviderId = 'serpapi' | 'duffel' | 'travelpayouts' | 'demo';

export interface Segment {
  from: string; // IATA
  to: string;
  departure: string; // ISO local "YYYY-MM-DDTHH:mm"
  arrival: string;
  airline: string;
  airlineCode?: string;
  flightNumber?: string;
  durationMin?: number;
}

export interface FlightOption {
  id: string;
  provider: ProviderId;
  from: string;
  to: string;
  date: string; // YYYY-MM-DD
  price: number; // ARS por persona
  currency: string;
  airlines: string[];
  airlineLogo?: string;
  departure: string;
  arrival: string;
  durationMin: number;
  stops: number;
  segments: Segment[];
  bookingUrl?: string; // link directo que entrega la fuente (si existe)
  bookingToken?: string; // SerpApi: para pedir opciones de compra
  estimated?: boolean; // true en modo demo o cuando el dato viene de caché histórico
  fetchedAt: string;
}

export interface SearchResult {
  provider: ProviderId;
  options: FlightOption[];
  priceLevel?: 'low' | 'typical' | 'high';
  typicalRange?: [number, number];
  sourceUrl?: string;
  note?: string;
}

/** Precio mínimo por fecha (para el calendario/matriz de coincidencias). */
export interface CalendarDay {
  date: string;
  price: number | null;
  airline?: string;
  stops?: number;
}

export interface CalendarResult {
  provider: ProviderId;
  from: string;
  to: string;
  days: CalendarDay[];
  note?: string;
}

export type Direction = 'ida' | 'vuelta';

export interface Participant {
  id: string;
  name: string;
  origin: string; // IATA
  color: string;
  budget?: number; // tope total ida+vuelta en ARS
  unavailable: string[]; // fechas YYYY-MM-DD en las que no puede viajar
  status: 'buscando' | 'elegido' | 'comprado';
  chosen?: { ida?: FlightOption; vuelta?: FlightOption };
  bookingCode?: string;
  joinedAt: string;
}

export interface DateVote {
  key: string; // "YYYY-MM-DD_YYYY-MM-DD"
  voters: string[]; // participant ids
}

export interface Expense {
  id: string;
  description: string;
  amount: number;
  paidBy: string; // participant id
  splitAmong: string[]; // participant ids
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Lodging {
  name: string;
  address: string;
  checkIn?: string; // "HH:mm"
  checkOut?: string;
  notes?: string;
}

export interface Activity {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  title: string;
  place?: string;
  attendees: string[]; // participant ids
}

export interface PackingItem {
  id: string;
  text: string;
  category: 'documentos' | 'ropa' | 'tecnologia' | 'salud' | 'trabajo' | 'otros';
  doneBy: string[]; // quiénes ya lo guardaron en la valija
}

export interface Trip {
  id: string;
  name: string;
  emoji: string;
  purpose: 'trabajo' | 'ocio';
  destinationProvince: string;
  destinations: string[]; // IATA del destino (uno o varios aeropuertos)
  windowStart: string; // primer día posible de llegada
  windowEnd: string; // último día posible de regreso
  nights: number; // duración deseada
  flexibleNights: number; // +/- noches aceptables
  arrivalTarget?: string; // "HH:mm" — hora ideal de llegada (ej. reunión de trabajo)
  participants: Participant[];
  votes: DateVote[];
  expenses: Expense[];
  checklist: ChecklistItem[];
  lodging?: Lodging;
  activities: Activity[];
  packing: PackingItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ProviderStatus {
  active: ProviderId;
  assistant?: boolean; // asistente con IA activado
  available: { id: ProviderId; label: string; configured: boolean; realtime: boolean; description: string }[];
}

export interface WeatherDay {
  date: string;
  max: number | null;
  min: number | null;
  rainProb: number | null; // %
  rainMm: number | null;
  code: number | null; // código WMO
}

export interface WeatherResult {
  kind: 'pronostico' | 'historico'; // pronóstico real o lo que hizo esos mismos días el año pasado
  days: WeatherDay[];
  source: string;
}
