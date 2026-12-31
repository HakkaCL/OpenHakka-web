/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: {
          DEFAULT: "rgb(var(--bg-paper-rgb) / <alpha-value>)",
          elevated: "rgb(var(--bg-elevated-rgb) / <alpha-value>)",
          warm: "rgb(var(--bg-warm-rgb) / <alpha-value>)",
          border: "rgb(var(--border-line-rgb) / <alpha-value>)",
          borderStrong: "rgb(var(--border-strong-rgb) / <alpha-value>)",
          control: "rgb(var(--border-control-rgb) / <alpha-value>)",
          ungraded: "rgb(var(--bar-ungraded-rgb) / <alpha-value>)",
        },
        ink: {
          DEFAULT: "rgb(var(--text-ink-rgb) / <alpha-value>)",
          secondary: "rgb(var(--text-secondary-rgb) / <alpha-value>)",
          muted: "rgb(var(--text-muted-rgb) / <alpha-value>)",
        },
        indigoHakka: {
          DEFAULT: "rgb(var(--accent-indigo-rgb) / <alpha-value>)",
          deep: "rgb(var(--accent-indigo-deep-rgb) / <alpha-value>)",
          soft: "rgb(var(--accent-indigo-soft-rgb) / <alpha-value>)",
          ink: "rgb(var(--accent-indigo-ink-rgb) / <alpha-value>)",
        },
        seal: {
          DEFAULT: "rgb(var(--accent-seal-rgb) / <alpha-value>)",
          hover: "rgb(var(--accent-seal-hover-rgb) / <alpha-value>)",
          soft: "rgb(var(--accent-seal-soft-rgb) / <alpha-value>)",
          on: "rgb(var(--accent-seal-on-rgb) / <alpha-value>)",
        },
        malachite: {
          DEFAULT: "rgb(var(--accent-malachite-rgb) / <alpha-value>)",
          soft: "rgb(var(--accent-malachite-soft-rgb) / <alpha-value>)",
        },
        ochre: {
          DEFAULT: "rgb(var(--accent-ochre-rgb) / <alpha-value>)",
          soft: "rgb(var(--accent-ochre-soft-rgb) / <alpha-value>)",
          on: "rgb(var(--accent-ochre-on-rgb) / <alpha-value>)",
        },
      },
      fontFamily: {
        serif: ["var(--font-serif-cjk)"],
        sans: ["var(--font-sans-cjk)"],
        ipa: [
          '"HakkaAtlas IPA"',
          '"Charis SIL"',
          '"Gentium Plus"',
          '"Doulos SIL"',
          '"Noto Sans TC"',
          '"PingFang TC"',
          "serif",
        ],
        mono: [
          '"JetBrains Mono"',
          '"SFMono-Regular"',
          '"Cascadia Code"',
          "ui-monospace",
          "monospace",
        ],
      },
      boxShadow: {
        sheet: "var(--shadow-sheet)",
        card: "var(--shadow-card)",
      },
    },
  },
  plugins: [],
};
