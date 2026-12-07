import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        night: { 950: "#0b1114", 900: "#101a1e", 800: "#16242a", 700: "#20333a", 600: "#2d454e" },
        sand: { 300: "#e9d3a8", 400: "#dcbc84", 500: "#c99f5c" },
        water: { 300: "#7fe0d6", 400: "#3fc9bb", 500: "#1fa79a", 600: "#14857b" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        arabic: ["var(--font-arabic)", "var(--font-sans)", "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
