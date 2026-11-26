import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { THEME_PREFERENCES, THEME_STORAGE_KEY } from "@7chat/ui";
import { describe, expect, it } from "vitest";
import { applyAppearance, readAppearance, type AppearanceStorage, type ThemeRoot } from "./appearance";

function memoryStorage(initial: Record<string, string> = {}): AppearanceStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
}

function root(): ThemeRoot & { classes: Set<string>; vars: Map<string, string> } {
  const classes = new Set<string>(["dark"]);
  const vars = new Map<string, string>();
  const dataset: { theme?: string; themePreference?: string } = {};
  return {
    classes,
    vars,
    dataset,
    classList: {
      add: (name) => classes.add(name),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
    },
    style: {
      setProperty: (name, value) => vars.set(name, value),
      removeProperty: (name) => vars.delete(name),
    },
  };
}

describe("appearance", () => {
  it("reads a legacy light value and ignores an unknown accent", () => {
    const storage = memoryStorage({ "7chat-theme": "light", "7chat-accent": "blue" });
    expect(readAppearance(storage, true)).toEqual({ preference: "light", accent: null, resolved: "light" });
  });

  it("follows the device when the saved preference is system", () => {
    const storage = memoryStorage({ "7chat-theme": "system" });
    expect(readAppearance(storage, false).resolved).toBe("light");
    expect(readAppearance(storage, true).resolved).toBe("dark");
  });

  it("previews by applying only when asked, and keeps the previous theme class off the root", () => {
    const storage = memoryStorage();
    const node = root();
    const applied = applyAppearance({
      preference: "amoled",
      accent: "#00ffcc",
      systemDark: true,
      root: node,
      storage,
    });
    expect(applied.resolved).toBe("amoled");
    expect(node.classes.has("dark")).toBe(false);
    expect(node.classes.has("theme-amoled")).toBe(true);
    expect(node.dataset.theme).toBe("amoled");
    expect(node.vars.get("--accent")).toBeTruthy();
    expect(node.vars.get("--ring")).toBe(node.vars.get("--accent"));
    expect(storage.data.get("7chat-theme")).toBe("amoled");
    expect(storage.data.get("7chat-accent")).toMatch(/^#[0-9a-f]{6}$/);

    applyAppearance({ preference: "contrast", accent: null, systemDark: true, root: node, storage });
    expect(node.classes.has("theme-amoled")).toBe(false);
    expect(node.classes.has("theme-contrast")).toBe(true);
    expect(node.vars.has("--accent")).toBe(false);
    expect(storage.data.has("7chat-accent")).toBe(false);
  });
});

describe("theme boot script", () => {
  it("uses the same storage key and theme names as the token module", () => {
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../public/theme-boot.js"), "utf8");
    expect(source).toContain(THEME_STORAGE_KEY);
    for (const name of THEME_PREFERENCES) expect(source).toContain(name);
    expect(source).toContain("theme-amoled");
    expect(source).toContain("theme-contrast");
    expect(source).not.toContain("unsafe");
  });
});
