import type { Config } from "tailwindcss";

/**
 * "Desert dawn" theme. The component code was written dark-first, so the
 * token names are kept and their values re-mapped to a warm light palette:
 *   night-*  → paper surfaces (950 page … 600 strong hairline)
 *   white    → ink (primary text)          slate-* → ink tints (secondary text)
 *   water-*  → deep teal accent            sand-*  → sand labels
 */
const ink = "#1E2A2D";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        white: ink,
        paper: "#FFFCF6",
        night: { 950: "#F5EEE2", 900: "#FFFCF6", 800: "#F1E8DA", 700: "#E7DCCA", 600: "#D6C6AC" },
        slate: { 100: ink, 200: "#2C3A3E", 300: "#3E4C50", 400: "#5E6A6D", 500: "#7D8789" },
        sand: { 300: "#9A6B2E", 400: "#B9894B", 500: "#B9894B" },
        water: { 300: "#0E6B65", 400: "#12807A", 500: "#0E6B65", 600: "#0B5752" },
        amber: { 200: "#7A4A00", 300: "#A8620A", 400: "#C97A1E", 500: "#C97A1E" },
        red: { 200: "#8F1D1D", 300: "#A12626", 500: "#C0392B" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "Georgia", "serif"],
        arabic: ["var(--font-arabic)", "var(--font-sans)", "sans-serif"],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(60,40,10,.04), 0 8px 24px -12px rgba(60,40,10,.18)",
      },
    },
  },
  plugins: [],
} satisfies Config;
