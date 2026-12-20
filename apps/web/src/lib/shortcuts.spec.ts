import { describe, expect, it } from "vitest";
import { matchShortcut, shortcutHint } from "@/lib/shortcuts";

const base = { ctrlKey: false, metaKey: false, altKey: false, shiftKey: false };

describe("shell shortcuts", () => {
  it("matches only chords that already have an action", () => {
    expect(matchShortcut({ ...base, key: "k", ctrlKey: true })).toBe("switcher");
    expect(matchShortcut({ ...base, key: "K", metaKey: true })).toBe("switcher");
    expect(matchShortcut({ ...base, key: "/", ctrlKey: true })).toBe("help");
    expect(matchShortcut({ ...base, key: ",", altKey: true })).toBe("settings");
    expect(matchShortcut({ ...base, key: "/" })).toBe("search");
    expect(matchShortcut({ ...base, key: "k" })).toBeNull();
    expect(matchShortcut({ ...base, key: ",", ctrlKey: true })).toBeNull();
  });

  it("labels the platform chord", () => {
    expect(shortcutHint("switcher", "MacIntel")).toBe("⌘K");
    expect(shortcutHint("help", "Win32")).toBe("Ctrl+/");
    expect(shortcutHint("settings", "Linux x86_64")).toBe("Alt+,");
  });
});
