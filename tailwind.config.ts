import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        ground: "var(--dp-color-ground)",
        surface: "var(--dp-color-surface)",
        ink: "var(--dp-color-ink)",
        "ink-secondary": "var(--dp-color-ink-secondary)",
        accent: "var(--dp-color-accent)",
        "surface-support": "var(--dp-color-surface-support)",
        "surface-compare": "var(--dp-color-surface-compare)",
        "surface-warm": "var(--dp-color-surface-warm)",
        "surface-cool": "var(--dp-color-surface-cool)",
      },
      fontFamily: {
        sans: ["var(--font-be-vietnam)", "Be Vietnam Pro", "system-ui", "sans-serif"],
        serif: ["var(--font-be-vietnam)", "Be Vietnam Pro", "system-ui", "sans-serif"],
      },
      borderRadius: {
        tray: "var(--dp-radius-tray)",
        surface: "var(--dp-radius-surface)",
        control: "var(--dp-radius-control)",
        pill: "var(--dp-radius-control)",
        disclosure: "var(--dp-radius-disclosure)",
        media: "var(--dp-radius-media)",
      },
      transitionDuration: {
        interaction: "var(--dp-motion-interaction)",
      },
    },
  },
  plugins: [],
};
export default config;
