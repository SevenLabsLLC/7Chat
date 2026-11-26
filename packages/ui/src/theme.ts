/**
 * Theme names, palettes, and accent contrast.
 * Color values here match packages/ui/src/tokens.css. The stylesheet is what the apps paint.
 */

export const THEME_STORAGE_KEY = "7chat-theme";
export const ACCENT_STORAGE_KEY = "7chat-accent";

export const THEME_PREFERENCES = ["system", "dark", "light", "amoled", "neon", "contrast"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type ResolvedTheme = Exclude<ThemePreference, "system">;

export const DOCUMENT_THEME_CLASSES = ["dark", "light", "theme-light", "theme-amoled", "theme-neon", "theme-contrast"] as const;

export interface ThemePalette {
  background: string;
  foreground: string;
  surface: string;
  surface2: string;
  surface3: string;
  border: string;
  muted: string;
  accent: string;
  accentForeground: string;
  danger: string;
  dangerForeground: string;
  ring: string;
}

/** Shared status colors. Dots stay readable on the light paper and on black. */
export const statusColors = {
  online: "146 42% 38%",
  idle: "38 70% 36%",
} as const;

export const themePalettes: Record<ResolvedTheme, ThemePalette> = {
  light: {
    background: "40 33% 95%",
    foreground: "36 12% 10%",
    surface: "40 43% 98%",
    surface2: "38 24% 90%",
    surface3: "38 18% 86%",
    border: "36 14% 49%",
    muted: "32 6% 35%",
    accent: "28 52% 34%",
    accentForeground: "36 40% 98%",
    danger: "5 52% 42%",
    dangerForeground: "0 0% 100%",
    ring: "28 52% 34%",
  },
  dark: {
    background: "220 16% 8%",
    foreground: "40 33% 93%",
    surface: "220 18% 12%",
    surface2: "220 16% 17%",
    surface3: "220 14% 22%",
    border: "218 12% 48%",
    muted: "220 10% 70%",
    accent: "33 62% 62%",
    accentForeground: "30 30% 10%",
    danger: "6 62% 68%",
    dangerForeground: "0 0% 0%",
    ring: "33 62% 62%",
  },
  amoled: {
    background: "0 0% 0%",
    foreground: "40 18% 96%",
    surface: "0 0% 0%",
    surface2: "220 8% 8%",
    surface3: "220 6% 12%",
    border: "220 6% 42%",
    muted: "220 6% 78%",
    accent: "33 70% 64%",
    accentForeground: "30 30% 8%",
    danger: "6 78% 66%",
    dangerForeground: "0 0% 0%",
    ring: "33 70% 64%",
  },
  neon: {
    background: "196 28% 6%",
    foreground: "170 24% 94%",
    surface: "194 24% 9%",
    surface2: "192 18% 14%",
    surface3: "192 16% 18%",
    border: "186 14% 42%",
    muted: "176 12% 74%",
    accent: "168 64% 48%",
    accentForeground: "180 40% 8%",
    danger: "350 72% 68%",
    dangerForeground: "0 0% 0%",
    ring: "168 64% 48%",
  },
  contrast: {
    background: "0 0% 0%",
    foreground: "0 0% 100%",
    surface: "0 0% 0%",
    surface2: "0 0% 14%",
    surface3: "0 0% 18%",
    border: "0 0% 100%",
    muted: "0 0% 88%",
    accent: "48 100% 50%",
    accentForeground: "0 0% 0%",
    danger: "0 100% 70%",
    dangerForeground: "0 0% 0%",
    ring: "48 100% 50%",
  },
};

const TEXT = 4.5;

export function parseThemePreference(value: string | null | undefined): ThemePreference {
  if (value && (THEME_PREFERENCES as readonly string[]).includes(value)) return value as ThemePreference;
  return "dark";
}

export function resolveTheme(preference: ThemePreference, systemDark: boolean): ResolvedTheme {
  if (preference === "system") return systemDark ? "dark" : "light";
  return preference;
}

/** Class on <html>. Dark keeps the existing `dark` class so the first paint matches index.html. */
export function documentThemeClass(theme: ResolvedTheme): string {
  return theme === "dark" ? "dark" : `theme-${theme}`;
}

/** Class pair for a preview subtree. It does not depend on the page theme. */
export function previewThemeClass(theme: ResolvedTheme): string {
  return `theme-preview theme-${theme}`;
}

export function parseAccentHex(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^#([0-9a-fA-F]{6})$/.exec(value.trim());
  return match ? `#${match[1]!.toLowerCase()}` : null;
}

export function themeSurfaces(theme: ResolvedTheme): string[] {
  const palette = themePalettes[theme];
  return [palette.background, palette.surface, palette.surface2, palette.surface3];
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface Hsl {
  h: number;
  s: number;
  l: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function channelToLinear(channel: number): number {
  const srgb = channel / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function rgbLuminance(rgb: Rgb): number {
  return 0.2126 * channelToLinear(rgb.r) + 0.7152 * channelToLinear(rgb.g) + 0.0722 * channelToLinear(rgb.b);
}

export function parseChannels(channels: string): Hsl {
  const [h, s, l] = channels.split(/[ %]+/).map(Number);
  return { h: h ?? 0, s: s ?? 0, l: l ?? 0 };
}

function hslToRgb(hsl: Hsl): Rgb {
  const h = ((hsl.h % 360) + 360) % 360;
  const s = clamp(hsl.s, 0, 100) / 100;
  const l = clamp(hsl.l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  if (hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = l - c / 2;
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

function hexToRgb(hex: string): Rgb {
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  };
}

function rgbToHsl(rgb: Rgb): Hsl {
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s: s * 100, l: l * 100 };
}

export function formatChannels(hsl: Hsl): string {
  return `${Math.round(hsl.h)} ${Math.round(hsl.s)}% ${Math.round(hsl.l)}%`;
}

function luminanceOf(channels: string): number {
  return rgbLuminance(hslToRgb(parseChannels(channels)));
}

export function contrastRatio(a: string, b: string): number {
  const left = luminanceOf(a);
  const right = luminanceOf(b);
  const [hi, lo] = left > right ? [left, right] : [right, left];
  return (hi + 0.05) / (lo + 0.05);
}

function contrastLuminance(left: number, right: number): number {
  const [hi, lo] = left > right ? [left, right] : [right, left];
  return (hi + 0.05) / (lo + 0.05);
}

export function channelsToHex(channels: string): string {
  const { r, g, b } = hslToRgb(parseChannels(channels));
  const part = (value: number) => Math.round(value).toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

export interface TunedAccent {
  accent: string;
  foreground: string;
}

function hueDelta(a: number, b: number): number {
  const delta = Math.abs(a - b) % 360;
  return Math.min(delta, 360 - delta);
}

/** True when the applied accent is more than a rounding step away from the chosen hex. */
export function accentWasAdjusted(hex: string, tuned: TunedAccent): boolean {
  const parsed = parseAccentHex(hex);
  if (!parsed) return false;
  const from = rgbToHsl(hexToRgb(parsed));
  const to = parseChannels(tuned.accent);
  return hueDelta(from.h, to.h) > 1 || Math.abs(from.s - to.s) > 1 || Math.abs(from.l - to.l) > 1;
}

/**
 * Keep the chosen hue and move lightness until the accent can be text on the theme surfaces
 * and a label on the accent fill still clears 4.5:1.
 */
export function tuneAccent(hex: string, surfaces: readonly string[]): TunedAccent | null {
  const parsed = parseAccentHex(hex);
  if (!parsed || surfaces.length === 0) return null;
  const start = rgbToHsl(hexToRgb(parsed));
  const h = start.h;
  const s = start.s;
  const backgroundLuminance = surfaces.map((surface) => luminanceOf(surface));

  const accentLuminance = (lightness: number) => rgbLuminance(hslToRgb({ h, s, l: lightness }));
  const againstSurfaces = (lightness: number) => {
    const accent = accentLuminance(lightness);
    return Math.min(...backgroundLuminance.map((surface) => contrastLuminance(accent, surface)));
  };
  const foregroundScores = (lightness: number) => {
    const accent = accentLuminance(lightness);
    return {
      black: contrastLuminance(accent, 0),
      white: contrastLuminance(accent, 1),
    };
  };
  const usable = (lightness: number) => {
    const scores = foregroundScores(lightness);
    return againstSurfaces(lightness) >= TEXT && Math.max(scores.black, scores.white) >= TEXT;
  };

  let lightness = start.l;
  if (!usable(lightness)) {
    let found: number | null = null;
    for (let delta = 1; delta <= 100 && found === null; delta += 1) {
      for (const candidate of [start.l - delta, start.l + delta]) {
        if (candidate < 0 || candidate > 100) continue;
        if (usable(candidate)) {
          found = candidate;
          break;
        }
      }
    }
    if (found !== null) lightness = found;
  }

  const scores = foregroundScores(lightness);
  const foreground = scores.black >= scores.white ? "0 0% 0%" : "0 0% 100%";
  return { accent: formatChannels({ h, s, l: lightness }), foreground };
}
