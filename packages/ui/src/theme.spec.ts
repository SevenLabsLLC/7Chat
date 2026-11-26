import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  accentWasAdjusted,
  channelsToHex,
  contrastRatio,
  documentThemeClass,
  parseAccentHex,
  parseThemePreference,
  previewThemeClass,
  resolveTheme,
  statusColors,
  themePalettes,
  tuneAccent,
  type ResolvedTheme,
  type ThemePalette,
} from "./theme";

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "tokens.css"), "utf8");

const cssKeys: Record<keyof ThemePalette, string> = {
  background: "--background",
  foreground: "--foreground",
  surface: "--surface",
  surface2: "--surface-2",
  surface3: "--surface-3",
  border: "--border",
  muted: "--muted",
  accent: "--accent",
  accentForeground: "--accent-foreground",
  danger: "--danger",
  dangerForeground: "--danger-foreground",
  ring: "--ring",
};

function block(marker: string): string {
  const found = css.split("}").find((part) => part.includes(marker));
  if (!found) throw new Error(`Missing CSS block ${marker}`);
  return found;
}

describe("theme preference", () => {
  it("keeps a saved light or dark value and falls back to dark", () => {
    expect(parseThemePreference("light")).toBe("light");
    expect(parseThemePreference("dark")).toBe("dark");
    expect(parseThemePreference("system")).toBe("system");
    expect(parseThemePreference("amoled")).toBe("amoled");
    expect(parseThemePreference("neon")).toBe("neon");
    expect(parseThemePreference("contrast")).toBe("contrast");
    expect(parseThemePreference(null)).toBe("dark");
    expect(parseThemePreference("purple")).toBe("dark");
  });

  it("resolves system from the device and leaves an explicit theme alone", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("amoled", false)).toBe("amoled");
    expect(resolveTheme("contrast", true)).toBe("contrast");
  });

  it("uses the dark class for the default theme and a theme class for the others", () => {
    expect(documentThemeClass("dark")).toBe("dark");
    expect(documentThemeClass("light")).toBe("theme-light");
    expect(documentThemeClass("neon")).toBe("theme-neon");
    expect(previewThemeClass("dark")).toBe("theme-preview theme-dark");
    expect(previewThemeClass("contrast")).toBe("theme-preview theme-contrast");
  });
});

describe("theme palettes", () => {
  const themes = Object.keys(themePalettes) as ResolvedTheme[];

  it("matches the stylesheet for each theme", () => {
    const markers: Record<ResolvedTheme, string> = {
      light: ".theme-preview.theme-light",
      dark: ".theme-preview.theme-dark",
      amoled: ".theme-preview.theme-amoled",
      neon: ".theme-preview.theme-neon",
      contrast: ".theme-preview.theme-contrast",
    };
    for (const theme of themes) {
      const source = block(markers[theme]);
      for (const [key, cssKey] of Object.entries(cssKeys)) {
        expect(source, `${theme} ${cssKey}`).toContain(`${cssKey}: ${themePalettes[theme][key as keyof ThemePalette]}`);
      }
    }
    const root = block("--space-unit");
    expect(root).toContain(`--status-online: ${statusColors.online}`);
    expect(root).toContain(`--status-idle: ${statusColors.idle}`);
    expect(root).toContain("--motion-duration: 200ms");
    expect(root).toContain("--motion-duration-fast: 150ms");
    expect(root).toContain("--motion-duration-slow: 250ms");
    expect(block(".theme-preview.theme-contrast")).toContain("--focus-width: 3px");
    expect(css).toContain("prefers-reduced-motion");
  });

  it("keeps text, borders, and status dots readable", () => {
    for (const theme of themes) {
      const palette = themePalettes[theme];
      const textSurfaces = [palette.background, palette.surface, palette.surface2, palette.surface3];
      const edges = [palette.background, palette.surface, palette.surface2];
      for (const surface of textSurfaces) {
        expect(contrastRatio(palette.foreground, surface), `${theme} foreground`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette.muted, surface), `${theme} muted`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette.accent, surface), `${theme} accent`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette.danger, surface), `${theme} danger`).toBeGreaterThanOrEqual(4.5);
      }
      for (const surface of edges) {
        expect(contrastRatio(palette.border, surface), `${theme} border`).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(statusColors.online, surface), `${theme} online`).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(statusColors.idle, surface), `${theme} idle`).toBeGreaterThanOrEqual(3);
      }
      expect(contrastRatio(palette.accentForeground, palette.accent), `${theme} accent label`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.dangerForeground, palette.danger), `${theme} danger label`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.ring, palette.background), `${theme} focus`).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps the default dark canvas at the existing theme color", () => {
    expect(channelsToHex(themePalettes.dark.background)).toBe("#111318");
  });
});

describe("custom accent", () => {
  it("accepts a 6-digit hex and rejects other strings", () => {
    expect(parseAccentHex("#C4A35A")).toBe("#c4a35a");
    expect(parseAccentHex("#fff")).toBeNull();
    expect(parseAccentHex("red")).toBeNull();
    expect(parseAccentHex("")).toBeNull();
  });

  it("shifts a color that would disappear and leaves a readable one close to the choice", () => {
    const lightSurfaces = [
      themePalettes.light.background,
      themePalettes.light.surface,
      themePalettes.light.surface2,
      themePalettes.light.surface3,
    ];
    const white = tuneAccent("#ffffff", lightSurfaces);
    expect(white).not.toBeNull();
    for (const surface of lightSurfaces) {
      expect(contrastRatio(white!.accent, surface)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(white!.foreground, white!.accent)).toBeGreaterThanOrEqual(4.5);
    expect(accentWasAdjusted("#ffffff", white!)).toBe(true);

    const black = tuneAccent("#000000", [themePalettes.amoled.background, themePalettes.amoled.surface2]);
    expect(black).not.toBeNull();
    expect(contrastRatio(black!.accent, themePalettes.amoled.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(black!.foreground, black!.accent)).toBeGreaterThanOrEqual(4.5);

    const brass = tuneAccent("#c4a35a", [themePalettes.dark.background, themePalettes.dark.surface]);
    expect(brass).not.toBeNull();
    expect(contrastRatio(brass!.accent, themePalettes.dark.background)).toBeGreaterThanOrEqual(4.5);
    const brassOnPaper = tuneAccent("#c4a35a", lightSurfaces);
    expect(brassOnPaper).not.toBeNull();
    expect(contrastRatio(brassOnPaper!.accent, themePalettes.light.background)).toBeGreaterThanOrEqual(4.5);
    expect(Number.parseFloat(brassOnPaper!.accent.split(" ").at(-1) ?? "")).toBeLessThan(70);
    expect(tuneAccent("nope", lightSurfaces)).toBeNull();
  });
});
