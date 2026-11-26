import {
  accentWasAdjusted,
  channelsToHex,
  parseAccentHex,
  previewThemeClass,
  resolveTheme,
  themePalettes,
  themeSurfaces,
  tuneAccent,
  type ResolvedTheme,
  type ThemePreference,
} from "@7chat/ui";
import { useEffect, useId, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useSession } from "@/stores/session";

const options: Array<{ id: ThemePreference; label: string; detail: string }> = [
  { id: "system", label: "System", detail: "Matches this device" },
  { id: "dark", label: "Dark", detail: "Ink" },
  { id: "light", label: "Light", detail: "Paper" },
  { id: "amoled", label: "AMOLED", detail: "True black" },
  { id: "neon", label: "Neon", detail: "Teal on ink" },
  { id: "contrast", label: "High contrast", detail: "Black and yellow" },
];

function systemIsDark(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function preferenceLabel(preference: ThemePreference): string {
  return options.find((option) => option.id === preference)?.label ?? "Dark";
}

export function ThemeButton() {
  const theme = useSession((state) => state.theme);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Theme, ${preferenceLabel(theme)}`}
        onClick={() => setOpen(true)}
      >
        Theme
      </Button>
      {open ? <ThemeDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function ThemeDialog({ onClose }: { onClose: () => void }) {
  const preference = useSession((state) => state.theme);
  const accent = useSession((state) => state.accent);
  const setAppearance = useSession((state) => state.setAppearance);
  const [draftPreference, setDraftPreference] = useState(preference);
  const [draftAccent, setDraftAccent] = useState(accent ?? "");
  const [systemDark, setSystemDark] = useState(systemIsDark);
  const accentField = useId();
  const noteId = useId();

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystemDark(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const resolved = resolveTheme(draftPreference, systemDark);
  const palette = themePalettes[resolved];
  const parsed = parseAccentHex(draftAccent);
  const invalid = draftAccent.trim().length > 0 && !parsed;
  const tuned = parsed ? tuneAccent(parsed, themeSurfaces(resolved)) : null;
  const adjusted = parsed && tuned ? accentWasAdjusted(parsed, tuned) : false;
  const pickerValue = parsed ?? channelsToHex(palette.accent);
  const previewStyle = tuned
    ? ({
        "--accent": tuned.accent,
        "--accent-foreground": tuned.foreground,
        "--ring": tuned.accent,
      } as CSSProperties)
    : undefined;

  function apply() {
    if (invalid) return;
    setAppearance(draftPreference, parsed);
    onClose();
  }

  return (
    <Dialog title="Theme" onClose={onClose}>
      <fieldset>
        <legend className="text-sm font-medium">Theme</legend>
        <div className="mt-2 space-y-2">
          {options.map((option) => {
            const swatchTheme: ResolvedTheme = option.id === "system" ? resolveTheme("system", systemDark) : option.id;
            const swatch = themePalettes[swatchTheme];
            return (
              <label key={option.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2">
                <input
                  type="radio"
                  name="theme-preference"
                  value={option.id}
                  checked={draftPreference === option.id}
                  onChange={() => setDraftPreference(option.id)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm">{option.label}</span>
                  <span className="block text-xs text-muted">{option.detail}</span>
                </span>
                <span className="flex h-6 overflow-hidden rounded-sm border" aria-hidden="true">
                  <span className="w-3" style={{ background: channelsToHex(swatch.background) }} />
                  <span className="w-3" style={{ background: channelsToHex(swatch.surface2) }} />
                  <span className="w-3" style={{ background: channelsToHex(swatch.accent) }} />
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {draftPreference === "system" ? (
        <p className="mt-2 text-xs text-muted">This device is using {systemDark ? "Dark" : "Light"}.</p>
      ) : null}
      <div className="mt-4">
        <p className="text-sm font-medium" id={accentField}>
          Accent
        </p>
        <p className="mt-1 text-xs text-muted">Buttons, links, and focus on this browser. Profile color is separate.</p>
        <div className="mt-2 flex items-end gap-2">
          <input
            className="h-11 w-14 shrink-0 cursor-pointer rounded-md border bg-surface px-1"
            type="color"
            value={pickerValue}
            aria-labelledby={accentField}
            onChange={(event) => setDraftAccent(event.target.value)}
          />
          <Input
            value={draftAccent}
            onChange={(event) => setDraftAccent(event.target.value)}
            placeholder={channelsToHex(palette.accent)}
            aria-label="Accent hex"
            spellCheck={false}
            maxLength={7}
            autoCapitalize="off"
          />
        </div>
        <button type="button" className="mt-2 min-h-11 text-sm text-accent underline" onClick={() => setDraftAccent("")}>
          Use theme accent
        </button>
        {invalid ? (
          <p role="alert" className="mt-1 text-sm text-danger">
            Use a hex color such as #c4a35a.
          </p>
        ) : null}
        {adjusted ? (
          <p id={noteId} className="mt-1 text-xs text-muted">
            Adjusted so it stays readable on this theme.
          </p>
        ) : null}
      </div>
      <div className={previewThemeClass(resolved)} style={previewStyle}>
        <div className="mt-4 rounded-md border bg-background p-3 text-foreground">
          <p className="text-sm font-medium">Preview</p>
          <p className="mt-1 text-xs text-muted">This sample changes before you apply it.</p>
          <p className="mt-2 rounded-md bg-surface-2 px-2 py-2 text-sm">A message on a raised surface.</p>
          <p className="mt-2 text-sm text-accent">Accent link</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground">Send</span>
            <span className="rounded-md border bg-surface px-3 py-1.5 text-sm">Surface</span>
          </div>
          <p className="mt-2 text-sm text-danger">Something needs attention.</p>
          <button type="button" className="mt-2 min-h-11 text-sm underline">
            Sample control
          </button>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted">Saved on this browser.</p>
      <div className="sticky bottom-0 -mx-5 mt-3 flex gap-2 border-t bg-surface px-5 py-3">
        <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" className="flex-1" disabled={invalid} onClick={apply}>
          Apply
        </Button>
      </div>
    </Dialog>
  );
}
