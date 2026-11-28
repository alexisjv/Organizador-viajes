// Caché en memoria + disco para no gastar cuota de las APIs con búsquedas repetidas.
import fs from 'node:fs';
import path from 'node:path';

const FILE = path.resolve('data/cache.json');
const TTL = Number(process.env.CACHE_MINUTES ?? 45) * 60_000;
let store: Record<string, { at: number; value: unknown }> = {};
try {
  store = JSON.parse(fs.readFileSync(FILE, 'utf8'));
} catch { /* sin caché previa */ }

let dirty = false;
setInterval(() => {
  if (!dirty) return;
  dirty = false;
  const now = Date.now();
  for (const [k, v] of Object.entries(store)) if (now - v.at > TTL * 4) delete store[k];
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFile(FILE, JSON.stringify(store), () => {});
}, 5_000).unref();

const inflight = new Map<string, Promise<unknown>>();

export async function cached<T>(key: string, fn: () => Promise<T>, ttl = TTL): Promise<T> {
  const hit = store[key];
  if (hit && Date.now() - hit.at < ttl) return hit.value as T;
  if (inflight.has(key)) return inflight.get(key) as Promise<T>;
  const p = fn()
    .then((value) => {
      store[key] = { at: Date.now(), value };
      dirty = true;
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
