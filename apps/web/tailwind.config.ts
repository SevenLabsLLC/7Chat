import type { Config } from "tailwindcss";

const SPACE_STEPS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 72, 80, 96];

function spacingScale(): Record<string, string> {
  const scale: Record<string, string> = { px: "1px" };
  for (const step of SPACE_STEPS) {
    scale[String(step)] = step === 0 ? "0px" : `calc(var(--space-unit) * ${step})`;
  }
  return scale;
}

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        surface: "hsl(var(--surface))",
        "surface-2": "hsl(var(--surface-2))",
        "surface-3": "hsl(var(--surface-3))",
        border: "hsl(var(--border))",
        muted: "hsl(var(--muted))",
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        danger: {
          DEFAULT: "hsl(var(--danger))",
          foreground: "hsl(var(--danger-foreground))",
        },
        ring: "hsl(var(--ring))",
        "status-online": "hsl(var(--status-online))",
        "status-idle": "hsl(var(--status-idle))",
      },
      spacing: spacingScale(),
      borderRadius: {
        lg: "var(--radius-lg)",
        md: "var(--radius-md)",
        sm: "var(--radius-sm)",
        xl: "var(--radius-xl)",
        full: "var(--radius-full)",
      },
      boxShadow: {
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        lg: "var(--shadow-lg)",
        xl: "var(--shadow-xl)",
      },
      fontFamily: {
        sans: "var(--font-sans)",
        mono: "var(--font-mono)",
      },
      fontSize: {
        xs: ["var(--text-xs)", { lineHeight: "var(--leading-xs)" }],
        sm: ["var(--text-sm)", { lineHeight: "var(--leading-sm)" }],
        base: ["var(--text-base)", { lineHeight: "var(--leading-base)" }],
        lg: ["var(--text-lg)", { lineHeight: "var(--leading-lg)" }],
        xl: ["var(--text-xl)", { lineHeight: "var(--leading-xl)" }],
        "2xl": ["var(--text-2xl)", { lineHeight: "var(--leading-2xl)" }],
        "3xl": ["var(--text-3xl)", { lineHeight: "var(--leading-3xl)" }],
        "4xl": ["var(--text-4xl)", { lineHeight: "var(--leading-4xl)" }],
        "5xl": ["var(--text-5xl)", { lineHeight: "var(--leading-5xl)" }],
      },
      transitionDuration: {
        DEFAULT: "var(--motion-duration)",
        75: "var(--motion-duration-fast)",
        100: "var(--motion-duration-fast)",
        150: "var(--motion-duration-fast)",
        200: "var(--motion-duration)",
        300: "var(--motion-duration-slow)",
        500: "var(--motion-duration-slow)",
        700: "var(--motion-duration-slow)",
        1000: "var(--motion-duration-slow)",
      },
      transitionTimingFunction: {
        DEFAULT: "var(--ease-standard)",
      },
    },
  },
  plugins: [],
} satisfies Config;
