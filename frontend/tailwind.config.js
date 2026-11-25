/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cobalt: {
          DEFAULT: '#2346C7',
          50: '#EEF2FF',
          100: '#E0E7FE',
          200: '#C7D2FE',
          300: '#A5B4FC',
          400: '#6875F5',
          500: '#2346C7',
          600: '#1C38A8',
          700: '#162C88',
          800: '#112269',
          900: '#0C184A',
        },
        'bomb-beige': {
          DEFAULT: '#E8D5B5',
          light: '#F2E6CE',
          dark: '#DAC097',
        },
        'warm-ivory': {
          DEFAULT: '#F5F0E6',
          light: '#FAF7F1',
          dark: '#E7DEC9',
        },
        'deep-graphite': {
          DEFAULT: '#252A35',
          light: '#343B4A',
          dark: '#181C23',
        },
        'muted-sand': {
          DEFAULT: '#C9B28F',
          light: '#D8C6A8',
          dark: '#B0956E',
        },
        'emergency-red': {
          DEFAULT: '#D64545',
          light: '#E26B6B',
          dark: '#AB2B2B',
        },
        'safe-green': {
          DEFAULT: '#3C8062',
          light: '#53A883',
          dark: '#2B5E47',
        },
      },
      fontFamily: {
        editorial: ['"Syne"', '"Cinzel"', 'serif'],
        industrial: ['"Space Grotesk"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      backgroundImage: {
        'grid-pattern': "radial-gradient(rgba(37, 42, 53, 0.08) 1px, transparent 1px)",
        'grid-pattern-dark': "radial-gradient(rgba(245, 240, 230, 0.08) 1px, transparent 1px)",
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'spin-slow': 'spin 12s linear infinite',
        'ping-slow': 'ping 2s cubic-bezier(0, 0, 0.2, 1) infinite',
        'radar-sweep': 'radar 4s linear infinite',
      },
      keyframes: {
        radar: {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        }
      }
    },
  },
  plugins: [],
}
