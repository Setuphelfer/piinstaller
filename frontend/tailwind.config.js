const tokens = require('./theme-tokens.cjs')

module.exports = {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      ...tokens.colors,
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', '"Segoe UI"', 'Roboto', 'Arial', 'sans-serif'],
      },
      colors: {
        primary: {
          50: '#f1f7fd',
          500: '#3d8bd0',
          600: '#2f79bf',
          700: '#295a84',
        },
        success: '#10b981',
        warning: '#f59e0b',
        danger: '#ef4444',
      },
      animation: {
        'spin-slow': 'spin 3s linear infinite',
        'pulse': 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      }
    },
  },
  plugins: [tokens.plugin],
}
