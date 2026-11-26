/** Original 7Chat mark: a seven-sided outline with a geometric 7. Not derived from another product. */
export const brandMark = {
  viewBox: "0 0 64 64",
  heptagon: "M32 6L52.33 15.79L57.35 37.79L43.28 55.43L20.72 55.43L6.65 37.79L11.67 15.79Z",
  seven: "M22 24H44L30 48",
} as const;

export const brand = {
  name: "7Chat",
  organization: "Seven Labs",
  mark: brandMark,
} as const;

export { escapeHtml, renderMarkdown } from "./markdown";
export {
  ACCENT_STORAGE_KEY,
  DOCUMENT_THEME_CLASSES,
  THEME_PREFERENCES,
  THEME_STORAGE_KEY,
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
  themeSurfaces,
  tuneAccent,
  type ResolvedTheme,
  type ThemePalette,
  type ThemePreference,
  type TunedAccent,
} from "./theme";
