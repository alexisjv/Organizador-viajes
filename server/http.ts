export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function fetchJson<T>(url: string, init: RequestInit = {}, timeoutMs = 25_000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    const text = await res.text();
    if (!res.ok) {
      let msg = text.slice(0, 300);
      try {
        const j = JSON.parse(text);
        msg = j.error ?? j.errors?.[0]?.message ?? j.message ?? msg;
      } catch { /* texto plano */ }
      throw new HttpError(res.status, `HTTP ${res.status}: ${msg}`);
    }
    return JSON.parse(text) as T;
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new HttpError(504, 'La fuente tardó demasiado en responder');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
