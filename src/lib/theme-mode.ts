import { useEffect, useState } from 'react';

// Modo de color: "system" sigue al celular/compu; "light" y "dark" lo fijan.
export type Mode = 'system' | 'light' | 'dark';
const KEY = 'rc:theme';

function read(): Mode {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

function apply(m: Mode) {
  const root = document.documentElement;
  if (m === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', m);
}

// Aplicar lo antes posible para evitar parpadeo.
if (typeof document !== 'undefined') apply(read());

const media = () => (typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null);

export function useThemeMode() {
  const [mode, setMode] = useState<Mode>(read);
  const [systemDark, setSystemDark] = useState(() => !!media()?.matches);
  useEffect(() => {
    const m = media();
    if (!m) return;
    const on = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    const on = () => setMode(read());
    window.addEventListener('rc:theme', on);
    return () => window.removeEventListener('rc:theme', on);
  }, []);
  const set = (m: Mode) => {
    try {
      if (m === 'system') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, m);
    } catch {
      /* sin storage */
    }
    apply(m);
    setMode(m);
    window.dispatchEvent(new Event('rc:theme'));
  };
  const dark = mode === 'dark' || (mode === 'system' && systemDark);
  return { mode, set, dark };
}
