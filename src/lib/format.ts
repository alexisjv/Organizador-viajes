const ars = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
export const money = (n: number | null | undefined, currency = 'ARS') =>
  n == null ? '—' : currency === 'ARS' ? ars.format(n) : new Intl.NumberFormat('es-AR', { style: 'currency', currency }).format(n);

export const compactMoney = (n: number | null | undefined) => {
  if (n == null) return '—';
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1).replace('.', ',')}M`;
  if (n >= 1000) return `$${Math.round(n / 1000)}k`;
  return `$${n}`;
};

const d = (iso: string) => new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
export const dayLabel = (iso: string) => {
  const x = d(iso);
  return `${x.toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '')} ${x.getDate()}/${x.getMonth() + 1}`;
};
export const longDay = (iso: string) => d(iso).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
export const weekdayShort = (iso: string) => d(iso).toLocaleDateString('es-AR', { weekday: 'narrow' });
export const dayNum = (iso: string) => d(iso).getDate();
export const monthShort = (iso: string) => d(iso).toLocaleDateString('es-AR', { month: 'short' });
export const time = (iso: string) => iso.slice(11, 16);
export const duration = (min: number) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} m`;
export const minutesOfDay = (iso: string) => +iso.slice(11, 13) * 60 + +iso.slice(14, 16);
export const todayIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
