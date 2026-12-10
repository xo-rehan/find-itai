/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif']
      },
      colors: {
        navy: {
          950: '#060D1A',
          900: '#0B1528',
          800: '#13223D',
          700: '#1E3356'
        },
        electric: {
          50: '#EFF6FF',
          100: '#DBEAFE',
          500: '#3B82F6',
          600: '#2563EB',
          700: '#1D4ED8'
        }
      },
      boxShadow: {
        soft: '0 4px 20px -2px rgba(11, 21, 40, 0.06), 0 2px 8px -2px rgba(11, 21, 40, 0.04)'
      }
    }
  },
  plugins: []
};
