import {
  ACCENT_STORAGE_KEY,
  DOCUMENT_THEME_CLASSES,
  THEME_STORAGE_KEY,
  channelsToHex,
  documentThemeClass,
  parseAccentHex,
  parseThemePreference,
  resolveTheme,
  themePalettes,
  themeSurfaces,
  tuneAccent,
  type ResolvedTheme,
  type ThemePreference,
  type TunedAccent,
} from "@7chat/ui";

export interface ThemeRoot {
  classList: { add(name: string): void; remove(...names: string[]): void };
  style: { setProperty(name: string, value: string): void; removeProperty(name: string): void };
  dataset: { theme?: string; themePreference?: string };
}

export interface AppearanceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function readAppearance(storage: Pick<AppearanceStorage, "getItem"> | undefined, systemDark: boolean): {
  preference: ThemePreference;
  accent: string | null;
  resolved: ResolvedTheme;
} {
  const preference = parseThemePreference(storage?.getItem(THEME_STORAGE_KEY));
  const accent = parseAccentHex(storage?.getItem(ACCENT_STORAGE_KEY));
  return { preference, accent, resolved: resolveTheme(preference, systemDark) };
}

export function applyAppearance(input: {
  preference: ThemePreference;
  accent: string | null;
  systemDark: boolean;
  root: ThemeRoot;
  storage?: AppearanceStorage;
}): { resolved: ResolvedTheme; accent: string | null; tuned: TunedAccent | null } {
  const accent = parseAccentHex(input.accent);
  const resolved = resolveTheme(input.preference, input.systemDark);
  const { root } = input;
  root.classList.remove(...DOCUMENT_THEME_CLASSES);
  root.classList.add(documentThemeClass(resolved));
  root.dataset.theme = resolved;
  root.dataset.themePreference = input.preference;
  const tuned = accent ? tuneAccent(accent, themeSurfaces(resolved)) : null;
  if (tuned) {
    root.style.setProperty("--accent", tuned.accent);
    root.style.setProperty("--accent-foreground", tuned.foreground);
    root.style.setProperty("--ring", tuned.accent);
  } else {
    root.style.removeProperty("--accent");
    root.style.removeProperty("--accent-foreground");
    root.style.removeProperty("--ring");
  }
  input.storage?.setItem(THEME_STORAGE_KEY, input.preference);
  if (accent) input.storage?.setItem(ACCENT_STORAGE_KEY, accent);
  else input.storage?.removeItem(ACCENT_STORAGE_KEY);
  if (typeof document !== "undefined") {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", channelsToHex(themePalettes[resolved].background));
  }
  return { resolved, accent, tuned };
}
