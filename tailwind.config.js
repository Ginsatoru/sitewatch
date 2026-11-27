const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'] },
      colors: {
        bg: v('bg'), panel: v('panel'), card: v('card'), raised: v('raised'),
        line: v('line'), divider: v('divider'), fg: v('fg'), muted: v('muted'), inverse: v('inverse'),
        brand: '#0f8abe', up: '#22c55e', down: '#ef4444',
      },
      borderRadius: { xl2: '1.25rem' },
    },
  },
  plugins: [],
};
