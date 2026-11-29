import { Monitor, Moon, Sun } from 'lucide-react';
import { useThemeMode, type Mode } from '../lib/theme-mode';

const NEXT: Record<Mode, Mode> = { system: 'light', light: 'dark', dark: 'system' };
const LABEL: Record<Mode, string> = { system: 'Tema: automático', light: 'Tema: claro', dark: 'Tema: oscuro' };

/** Botón que alterna automático → claro → oscuro. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { mode, set } = useThemeMode();
  const Icon = mode === 'light' ? Sun : mode === 'dark' ? Moon : Monitor;
  return (
    <button
      type="button"
      onClick={() => set(NEXT[mode])}
      className={`grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25 active:scale-90 ${className}`}
      title={`${LABEL[mode]} (tocá para cambiar)`}
      aria-label={LABEL[mode]}
    >
      <Icon key={mode} size={18} className="animate-pop" />
    </button>
  );
}
