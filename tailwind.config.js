/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        alabaster: '#FAF9F6',
        pine: {
          DEFAULT: '#1B4332',
          light: '#2D6A4F',
          dark: '#132F23',
          soft: '#ECF3F0',
        },
        berry: {
          DEFAULT: '#9B2226',
          light: '#B63237',
          soft: '#FDF2F2',
        },
        gold: {
          DEFAULT: '#D4A373',
          light: '#E9CFAF',
          soft: '#FBF6EF',
        },
        charcoal: '#1F2937',
        slateMuted: '#6B7280',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(27, 67, 50, 0.04), 0 4px 14px rgba(27, 67, 50, 0.04)',
        cardHover: '0 4px 12px rgba(27, 67, 50, 0.08), 0 10px 24px rgba(27, 67, 50, 0.06)',
      },
    },
  },
  plugins: [],
};
