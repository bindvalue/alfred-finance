/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Tokens semânticos via CSS variables (ver index.css) -> tema escuro/claro
        bg: 'rgb(var(--bg) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        elevated: 'rgb(var(--elevated) / <alpha-value>)',
        line: 'rgb(var(--line) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        gold: 'rgb(var(--gold) / <alpha-value>)',
        pos: 'rgb(var(--pos) / <alpha-value>)',
        neg: 'rgb(var(--neg) / <alpha-value>)',
        warn: 'rgb(var(--warn) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'SF Pro Text', 'Segoe UI', 'sans-serif'],
        display: ['Playfair Display', 'Georgia', 'serif'],
      },
      transitionTimingFunction: { apple: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      keyframes: {
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        'fade-out': { from: { opacity: 1 }, to: { opacity: 0 } },
        'rise-in': { from: { opacity: 0, transform: 'translateY(10px)' }, to: { opacity: 1, transform: 'none' } },
        'sheet-in': { from: { opacity: 0, transform: 'translateY(40px) scale(0.98)' }, to: { opacity: 1, transform: 'none' } },
        'sheet-out': { from: { opacity: 1, transform: 'none' }, to: { opacity: 0, transform: 'translateY(24px) scale(0.98)' } },
        'pop-in': { from: { opacity: 0, transform: 'scale(0.95)' }, to: { opacity: 1, transform: 'none' } },
        'logo-draw': {
          '0%': { strokeDashoffset: '100', opacity: '0' },
          '15%': { opacity: '1' },
          '100%': { strokeDashoffset: '0', opacity: '1' },
        },
        'logo-fill': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'logo-knot-pulse': {
          '0%': { opacity: '0', transform: 'scale(0.5)' },
          '55%': { opacity: '1', transform: 'scale(1.24)', filter: 'drop-shadow(0 0 6px rgba(245, 158, 11, 0.8))' },
          '100%': { opacity: '1', transform: 'scale(1)', filter: 'drop-shadow(0 0 2px rgba(245, 158, 11, 0.35))' },
        },
        'logo-halo': {
          '0%': { opacity: '0', transform: 'scale(0.6)' },
          '45%': { opacity: '0.45', transform: 'scale(1.8)' },
          '100%': { opacity: '0', transform: 'scale(2.2)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 220ms cubic-bezier(0.22,1,0.36,1) both',
        'fade-out': 'fade-out 180ms ease-in both',
        'rise-in': 'rise-in 480ms cubic-bezier(0.22,1,0.36,1) both',
        'sheet-in': 'sheet-in 360ms cubic-bezier(0.22,1,0.36,1) both',
        'sheet-out': 'sheet-out 180ms ease-in both',
        'pop-in': 'pop-in 160ms cubic-bezier(0.22,1,0.36,1) both',
        'logo-draw': 'logo-draw 1s ease-in-out forwards',
        'logo-draw-tie': 'logo-draw 0.82s ease-in-out 0.18s forwards',
        'logo-fill': 'logo-fill 0.45s ease-in-out 0.72s forwards',
        'logo-knot': 'logo-knot-pulse 0.52s ease-in-out 0.82s forwards',
        'logo-halo': 'logo-halo 0.65s ease-in-out 0.85s forwards',
      },
      borderRadius: { xl: '14px', '2xl': '20px' },
      boxShadow: {
        card: '0 1px 0 rgb(255 255 255 / 0.03) inset, 0 8px 24px -12px rgb(0 0 0 / 0.5)',
      },
    },
  },
  plugins: [],
}
