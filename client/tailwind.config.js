/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Poppins', 'Inter', 'sans-serif'],
      },
      colors: {
        navy: {
          50: '#f1f5fb', 100: '#dfe8f5', 200: '#c3d3ea', 300: '#97b2d9', 400: '#6489c2',
          500: '#4167a8', 600: '#32528c', 700: '#2a4372', 800: '#1d3158', 900: '#12213f', 950: '#0b1730',
        },
        teal: {
          50: '#effefb', 100: '#c8fff4', 200: '#92fbe9', 300: '#54f0da', 400: '#20dbc5',
          500: '#08bfae', 600: '#029a8f', 700: '#067b74', 800: '#0a625d', 900: '#0d514e',
        },
      },
      boxShadow: {
        soft: '0 1px 2px rgba(18,33,63,0.04), 0 4px 16px rgba(18,33,63,0.06)',
        lift: '0 2px 4px rgba(18,33,63,0.05), 0 12px 32px rgba(18,33,63,0.10)',
      },
      keyframes: {
        'fade-up': { '0%': { opacity: 0, transform: 'translateY(8px)' }, '100%': { opacity: 1, transform: 'none' } },
        'slide-in': { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'none' } },
        'toast-in': { '0%': { opacity: 0, transform: 'translateY(-8px) scale(.98)' }, '100%': { opacity: 1, transform: 'none' } },
      },
      animation: {
        'fade-up': 'fade-up .35s ease both',
        'slide-in': 'slide-in .2s ease both',
        'toast-in': 'toast-in .2s ease both',
      },
    },
  },
  plugins: [],
};
