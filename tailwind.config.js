/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        display: ['"Bricolage Grotesque"', '"Plus Jakarta Sans"', 'sans-serif'],
      },
      colors: {
        celeste: { 50: '#eff9ff', 100: '#def1ff', 200: '#b6e5ff', 300: '#75d1ff', 400: '#2cbaff', 500: '#00a0f0', 600: '#007fcd', 700: '#0065a6', 800: '#055689', 900: '#0a4771', 950: '#072d4b' },
        sol: { 300: '#fcd772', 400: '#fbc444', 500: '#f5a623', 600: '#d97f0b' },
        ink: { 900: '#0b1b2e', 700: '#2a3b52', 500: '#5b6b80', 300: '#a8b4c3', 100: '#e8edf3', 50: '#f5f8fb' },
      },
      boxShadow: {
        card: '0 1px 2px rgba(11,27,46,.04), 0 8px 24px -8px rgba(11,27,46,.12)',
        lift: '0 2px 4px rgba(11,27,46,.06), 0 18px 40px -12px rgba(11,27,46,.25)',
      },
      keyframes: {
        fly: { '0%': { transform: 'translateX(-10%) translateY(4px) rotate(-4deg)' }, '50%': { transform: 'translateX(5%) translateY(-4px) rotate(2deg)' }, '100%': { transform: 'translateX(-10%) translateY(4px) rotate(-4deg)' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        pop: { '0%': { transform: 'scale(.96)', opacity: 0 }, '100%': { transform: 'scale(1)', opacity: 1 } },
      },
      animation: { fly: 'fly 6s ease-in-out infinite', shimmer: 'shimmer 1.4s infinite', pop: 'pop .25s ease-out' },
    },
  },
  plugins: [],
};
