/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: '#FFFBF5',
        paper: '#FFF8EE',
        primary: { DEFAULT: '#5B8C5A', light: '#8BBF8A', dark: '#3D6B3C' },
        accent: { DEFAULT: '#C084FC', light: '#DDB6FE', dark: '#9333EA' },
        rose: { DEFAULT: '#F472B6', light: '#FBCFE8', dark: '#DB2777' },
        sky: { DEFAULT: '#60A5FA', light: '#BAE6FD', dark: '#2563EB' },
        gold: '#F59E0B',
        ink: '#2D2B2A',
        cosmos: '#1A1625',
        fresh: { 50: '#FFF9F0', 100: '#FFF0D6', 200: '#FFE4B8' },
        sketch: { border: '#C4B5A0', line: '#8B7E6E', faint: '#E8DFD1' },
      },
      fontFamily: {
        hand: ['Georgia', '"Noto Serif SC"', 'serif'],
        body: ['"Times New Roman"', '"Noto Serif SC"', 'Georgia', 'serif'],
      },
      borderRadius: {
        sketchy: '255px 15px 225px 15px/15px 225px 15px 255px',
      },
      animation: {
        'pulse-glow': 'pulseGlow 2s ease-in-out infinite',
        'float': 'float 3s ease-in-out infinite',
        'grow-in': 'growIn 0.5s ease-out forwards',
        'wobble': 'wobble 0.5s ease-in-out',
        'scribble': 'scribble 0.3s ease-out forwards',
        'wiggle': 'wiggle 2s ease-in-out infinite',
      },
      keyframes: {
        pulseGlow: {
          '0%, 100%': { opacity: '1', filter: 'brightness(1)' },
          '50%': { opacity: '0.8', filter: 'brightness(1.3)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        growIn: {
          '0%': { transform: 'scale(0)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        wobble: {
          '0%': { transform: 'rotate(0deg)' },
          '25%': { transform: 'rotate(-2deg)' },
          '75%': { transform: 'rotate(2deg)' },
          '100%': { transform: 'rotate(0deg)' },
        },
        scribble: {
          '0%': { strokeDashoffset: '100' },
          '100%': { strokeDashoffset: '0' },
        },
        wiggle: {
          '0%, 100%': { transform: 'rotate(-1deg)' },
          '50%': { transform: 'rotate(1deg)' },
        },
      },
      boxShadow: {
        'sketch': '3px 3px 0px #C4B5A0',
        'sketch-hover': '4px 4px 0px #8B7E6E',
        'sketch-sm': '2px 2px 0px #C4B5A0',
      },
    },
  },
  plugins: [],
}
