// Sistema de colores con modo claro y oscuro.
// Cada color es una variable CSS: en modo oscuro los tonos claros (fondos de chips, tarjetas)
// pasan a ser oscuros y los textos oscuros pasan a ser claros, así toda la app cambia sola.
// El modo se elige con data-theme="light|dark" en <html>; sin atributo, sigue al sistema.
import plugin from 'tailwindcss/plugin';
import twColors from 'tailwindcss/colors';

const hexToRgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

const palettes = {
  celeste: { 50: '#eff9ff', 100: '#def1ff', 200: '#b6e5ff', 300: '#75d1ff', 400: '#2cbaff', 500: '#00a0f0', 600: '#007fcd', 700: '#0065a6', 800: '#055689', 900: '#0a4771', 950: '#072d4b' },
  sol: { 50: '#fffbea', 100: '#fff3c4', 200: '#fde68a', 300: '#fcd772', 400: '#fbc444', 500: '#f5a623', 600: '#d97f0b', 700: '#b45f06', 800: '#8c4a0a', 900: '#6b390c', 950: '#3d1f05' },
  emerald: twColors.emerald,
  amber: twColors.amber,
  rose: twColors.rose,
  violet: twColors.violet,
  sky: twColors.sky,
};
const SHADES = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];
// En oscuro: los tonos de fondo (50–200) se oscurecen y los de texto (700–950) se aclaran.
const DARK_SWAP = { 50: '950', 100: '900', 200: '800', 300: '700', 700: '300', 800: '200', 900: '100', 950: '50' };

// Neutros con un leve tinte celeste. "paper" = superficie de tarjetas, "canvas" = fondo de la página.
const ink = {
  light: { 50: '#f5f8fb', 100: '#e8edf3', 300: '#a8b4c3', 500: '#5b6b80', 700: '#2a3b52', 900: '#0b1b2e', paper: '#ffffff', canvas: '#f3f6fa' },
  dark: { 50: '#142030', 100: '#22324a', 300: '#4d5e75', 500: '#93a3b8', 700: '#c6d2df', 900: '#eef3f8', paper: '#101b29', canvas: '#08111c' },
};

function vars(mode) {
  const out = {};
  for (const [name, pal] of Object.entries(palettes)) {
    for (const s of SHADES) {
      const src = mode === 'dark' && DARK_SWAP[s] ? DARK_SWAP[s] : s;
      out[`--c-${name}-${s}`] = hexToRgb(pal[src]);
    }
  }
  for (const [k, v] of Object.entries(ink[mode])) out[`--c-ink-${k}`] = hexToRgb(v);
  return out;
}

const cssColor = (v) => `rgb(var(${v}) / <alpha-value>)`;
const colorScale = (name) => Object.fromEntries(SHADES.map((s) => [s, cssColor(`--c-${name}-${s}`)]));

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['variant', ['@media (prefers-color-scheme: dark) { &:where(:root:not([data-theme=light]) *) }', '&:where([data-theme=dark] *)']],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        display: ['"Bricolage Grotesque"', '"Plus Jakarta Sans"', 'sans-serif'],
      },
      colors: {
        ...Object.fromEntries(Object.keys(palettes).map((n) => [n, colorScale(n)])),
        ink: Object.fromEntries(['50', '100', '300', '500', '700', '900'].map((s) => [s, cssColor(`--c-ink-${s}`)])),
        paper: cssColor('--c-ink-paper'),
        canvas: cssColor('--c-ink-canvas'),
      },
      boxShadow: {
        card: '0 1px 2px rgb(11 27 46 / .04), 0 8px 24px -8px rgb(11 27 46 / .14)',
        lift: '0 2px 4px rgb(11 27 46 / .06), 0 18px 40px -12px rgb(11 27 46 / .28)',
      },
      keyframes: {
        fly: { '0%,100%': { transform: 'translateY(4px) rotate(-3deg)' }, '50%': { transform: 'translateY(-6px) rotate(2deg)' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        pop: { '0%': { transform: 'translateY(6px) scale(.98)', opacity: 0 }, '100%': { transform: 'none', opacity: 1 } },
        drift: { '0%': { transform: 'translateX(-30%)' }, '100%': { transform: 'translateX(130vw)' } },
        stamp: { '0%': { transform: 'scale(2.4) rotate(-18deg)', opacity: 0 }, '60%': { transform: 'scale(.92) rotate(-12deg)', opacity: 1 }, '100%': { transform: 'scale(1) rotate(-12deg)', opacity: 1 } },
        wiggle: { '0%,100%': { transform: 'rotate(0)' }, '25%': { transform: 'rotate(-8deg)' }, '75%': { transform: 'rotate(8deg)' } },
        flip: { '0%': { transform: 'translateY(-6px) rotateX(55deg)' }, '100%': { transform: 'none' } },
        rise: { '0%': { transform: 'translateY(14px)', opacity: 0 }, '100%': { transform: 'none', opacity: 1 } },
      },
      animation: {
        fly: 'fly 5s ease-in-out infinite',
        shimmer: 'shimmer 1.4s infinite',
        pop: 'pop .35s cubic-bezier(.2,.8,.2,1) both',
        drift: 'drift linear infinite',
        stamp: 'stamp .5s cubic-bezier(.2,.8,.2,1) both',
        wiggle: 'wiggle .5s ease-in-out',
        flip: 'flip .45s cubic-bezier(.2,.8,.2,1) both',
        rise: 'rise .5s cubic-bezier(.2,.8,.2,1) both',
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({
        ':root': { ...vars('light'), colorScheme: 'light' },
        '@media (prefers-color-scheme: dark)': { ':root:not([data-theme=light])': { ...vars('dark'), colorScheme: 'dark' } },
        ':root[data-theme=dark]': { ...vars('dark'), colorScheme: 'dark' },
      });
    }),
  ],
};
