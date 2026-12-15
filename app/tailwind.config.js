/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "var(--paper)",
        surface: "var(--surface)",
        sunk: "var(--sunk)",
        rule: "var(--rule)",
        "rule-strong": "var(--rule-strong)",
        fg: "var(--fg)",
        fg2: "var(--fg2)",
        fg3: "var(--fg3)",
        cobalt: "var(--cobalt)",
        amber: "var(--amber)",
        // names the treatment-gap views were written against
        ink: "var(--ink)",
        panel: "var(--panel)",
        panel2: "var(--panel2)",
        line: "var(--line)",
        text: "var(--text)",
        muted: "var(--muted)",
        "gap-low": "var(--gap-low)",
        "gap-mid": "var(--gap-mid)",
        "gap-high": "var(--gap-high)",
      },
      fontFamily: {
        sans: ["Archivo", "system-ui", "sans-serif"],
        quote: ["Literata", "Georgia", "serif"],
        // the gap views asked for mono numbers; tabular Archivo stands in
        mono: ["Archivo", "system-ui", "sans-serif"],
      },
      maxWidth: {
        page: "76rem",
        prose: "40rem",
      },
    },
  },
  plugins: [],
};
