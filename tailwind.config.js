/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        ink: {
          50: '#f6f7f9',
          100: '#eceef2',
          200: '#d9dde5',
          300: '#b8c0cf',
          400: '#8f9bb1',
          500: '#6b7893',
          600: '#505d78',
          700: '#3c4760',
          800: '#2a3349',
          900: '#1b2233',
          950: '#111623',
        },
        accent: {
          400: '#7c8cff',
          500: '#5b6ef5',
          600: '#4959d8',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};
