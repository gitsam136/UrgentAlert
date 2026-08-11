/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        clinical: '#F7F8FA',
        ink: '#14213D',
        alert: '#E63946',
        alertDark: '#C1121F',
        signal: '#2A9D8F',
        mute: '#6B7280',
        line: '#E2E5EA',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        body: ['"Inter"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      keyframes: {
        radar: {
          '0%': { transform: 'scale(0.3)', opacity: '0.9' },
          '100%': { transform: 'scale(1.6)', opacity: '0' },
        },
        pulseDot: {
          '0%, 100%': { transform: 'scale(1)' },
          '50%': { transform: 'scale(1.25)' },
        },
      },
      animation: {
        radar1: 'radar 2.4s ease-out infinite',
        radar2: 'radar 2.4s ease-out infinite 0.8s',
        radar3: 'radar 2.4s ease-out infinite 1.6s',
        pulseDot: 'pulseDot 1.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
