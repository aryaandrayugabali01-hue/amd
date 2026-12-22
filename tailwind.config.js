/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        "quantum-dark": "#050a18",
        "quantum-blue": "#0a192f",
        "quantum-neon": "#00f2ff",
        "quantum-gold": "#d4af37",
      },
    },
  },
  plugins: [],
};
