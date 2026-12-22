/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        amd: {
          navy: "#001f3f",
          deep: "#061426",
          surface: "#092744",
          elevated: "#0d3456",
          silver: "#c0c7d1",
          cyan: "#00e5ff",
        },
      },
    },
  },
  plugins: [],
};
