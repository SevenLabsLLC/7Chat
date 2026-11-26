import { describe, expect, it } from "vitest";
import { EMOJI_GROUPS, readRecentEmoji, rememberEmoji, searchEmoji } from "@/lib/emoji-catalog";

function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

describe("emoji catalog", () => {
  it("searches by name and keyword", () => {
    expect(searchEmoji("thumb").some((entry) => entry.emoji === "👍")).toBe(true);
    expect(searchEmoji("heart").some((entry) => entry.emoji === "❤️")).toBe(true);
    expect(searchEmoji("tada").some((entry) => entry.emoji === "🎉")).toBe(true);
    expect(searchEmoji("zzzz-nope")).toEqual([]);
    expect(EMOJI_GROUPS.length).toBeGreaterThan(0);
  });

  it("remembers recent picks from this browser", () => {
    const storage = memory();
    expect(rememberEmoji("👍", storage)).toEqual(["👍"]);
    expect(rememberEmoji("❤️", storage)).toEqual(["❤️", "👍"]);
    expect(rememberEmoji("👍", storage)).toEqual(["👍", "❤️"]);
    expect(readRecentEmoji(storage)).toEqual(["👍", "❤️"]);
    storage.setItem("7chat-recent-emoji", "{");
    expect(readRecentEmoji(storage)).toEqual([]);
  });
});
