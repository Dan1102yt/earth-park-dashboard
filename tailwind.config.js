// Los colores salen de variables CSS (src/estilos/colores.css): así el modo claro y el oscuro cambian
// todas las pantallas a la vez, sin parches por pantalla. "blanco" y "negro" no cambian con el tema
// (texto sobre botones verdes y sobre fotos).
const ESCALA = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const variable = (nombre) => `rgb(var(--${nombre}) / <alpha-value>)`;
const escala = (nombre) => Object.fromEntries(ESCALA.map((k) => [k, variable(`${nombre}-${k}`)]));
const ESCALAS = ["gray", "emerald", "lime", "amber", "red", "sky", "green", "fuchsia", "pink", "violet", "yellow", "blue", "rose", "orange"];

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ...Object.fromEntries(ESCALAS.map((n) => [n, escala(n)])),
        white: variable("white"),
        black: variable("black"),
        blanco: "#ffffff",
        negro: "#000000",
        // Verde de la marca (mismo que emerald) y terracota de la mariposa
        earth: escala("emerald"),
        bark: {
          50:  '#fdf3ef', 100: '#fbe4da', 200: '#f6c5b2', 300: '#ee9d82', 400: '#e26a4e', 500: '#c4472a',
          600: '#a0311a', 700: '#822515', 800: '#691d11', 900: '#56180e', 950: '#2e0b07',
        },
        // Superficies que dependen del tema (index.css)
        fondo: variable("fondo"),
        hoja: variable("hoja"),
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Outfit', 'system-ui', 'sans-serif'],
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'slide-in-right': 'slideInRight 0.3s ease-out',
        'pulse-soft': 'pulseSoft 2s infinite',
        'scale-in': 'scaleIn 0.2s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideInRight: {
          '0%': { opacity: '0', transform: 'translateX(16px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.7' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.95)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      backdropBlur: {
        xs: '2px',
      },
    },
  },
  plugins: [],
};
