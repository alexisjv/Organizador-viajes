// Feriados nacionales de Argentina. Fuente: ArgentinaDatos (https://argentinadatos.com), que
// replica el calendario oficial publicado por el Gobierno. Si no responde, se usan los
// feriados inamovibles (fecha fija por ley 27.399) como respaldo.
import { cached } from './cache';
import { fetchJson } from './http';

export interface Holiday { date: string; name: string; type: string }

const FIXED: [string, string][] = [
  ['01-01', 'Año Nuevo'],
  ['03-24', 'Día Nacional de la Memoria por la Verdad y la Justicia'],
  ['04-02', 'Día del Veterano y de los Caídos en la Guerra de Malvinas'],
  ['05-01', 'Día del Trabajador'],
  ['05-25', 'Día de la Revolución de Mayo'],
  ['06-20', 'Paso a la Inmortalidad del Gral. Manuel Belgrano'],
  ['07-09', 'Día de la Independencia'],
  ['12-08', 'Inmaculada Concepción de María'],
  ['12-25', 'Navidad'],
];

export async function holidays(year: number): Promise<Holiday[]> {
  try {
    return await cached(`feriados:${year}`, async () => {
      const data = await fetchJson<{ fecha: string; nombre: string; tipo: string }[]>(
        `https://api.argentinadatos.com/v1/feriados/${year}`,
        {},
        8_000,
      );
      return data.map((d) => ({ date: d.fecha, name: d.nombre, type: d.tipo }));
    }, 24 * 3600_000);
  } catch {
    return FIXED.map(([md, name]) => ({ date: `${year}-${md}`, name, type: 'inamovible' }));
  }
}

export async function usdToArs(): Promise<number | undefined> {
  // Cotización del dólar tarjeta (lo que efectivamente paga quien compra con tarjeta en USD).
  try {
    return await cached('dolar:tarjeta', async () => {
      const d = await fetchJson<{ venta: number }>('https://dolarapi.com/v1/dolares/tarjeta', {}, 8_000);
      return d.venta;
    }, 6 * 3600_000);
  } catch {
    return undefined;
  }
}
