/** @type {import('tailwindcss').Config} */
// Cores vêm de tokens semânticos (CSS vars em styles.css) — o mesmo token resolve no tema claro e escuro.
const token = (nome) => `rgb(var(--${nome}) / <alpha-value>)`;
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        fundo: token('fundo'),
        superficie: token('superficie'),
        'superficie-2': token('superficie-2'),
        borda: token('borda'),
        regua: token('regua'),
        'borda-controle': token('borda-controle'),
        texto: token('texto'),
        suave: token('texto-suave'),
        marca: token('marca'),
        'marca-forte': token('marca-forte'),
        'sobre-marca': token('sobre-marca'),
        sol: token('sol'),
        sucesso: token('sucesso'),
        perigo: token('perigo'),
        foco: token('foco'),
      },
      fontFamily: {
        display: ['"Bricolage Grotesque Variable"', 'system-ui', 'sans-serif'],
        sans: ['"DM Sans Variable"', 'system-ui', 'sans-serif'],
      },
      boxShadow: { calor: '0 18px 50px -20px rgb(var(--marca) / 0.45)' },
      keyframes: {
        surgir: { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        flutuar: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-10px)' } },
      },
      animation: { surgir: 'surgir .45s ease-out both', flutuar: 'flutuar 6s ease-in-out infinite' },
    },
  },
  plugins: [],
};
