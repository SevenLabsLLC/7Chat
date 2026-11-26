import { describe, expect, it } from "vitest";
import { buildPlaces, filterPlaces, isQuickSwitcherChord, shortcutLabel, type SwitchChannelInput } from "@/lib/switcher";

const design = { id: "com-design", name: "Design", visibility: "public" as const };
const lab = { id: "com-lab", name: "Lab", visibility: "private" as const };

function channel(partial: Partial<SwitchChannelInput> & Pick<SwitchChannelInput, "id" | "name">): SwitchChannelInput {
  return {
    topic: "",
    type: "text",
    restricted: false,
    position: 0,
    ...partial,
  };
}

describe("quick switcher places", () => {
  const places = buildPlaces({
    communities: [design, lab],
    communityChannels: [
      {
        communityId: design.id,
        channels: [
          channel({ id: "ch-lounge", name: "lounge", type: "voice", position: 2, topic: "hang out" }),
          channel({ id: "ch-general", name: "general", position: 0 }),
          channel({ id: "ch-specs", name: "specs", type: "forum", position: 1, restricted: true }),
        ],
      },
    ],
    conversations: [
      {
        id: "dm-ada",
        kind: "dm",
        name: null,
        members: [
          { id: "me", username: "sam", displayName: "Sam" },
          { id: "ada", username: "ada", displayName: "Ada Lovelace" },
        ],
      },
      {
        id: "group-review",
        kind: "group",
        name: "Review",
        members: [
          { id: "me", username: "sam", displayName: "Sam" },
          { id: "ada", username: "ada", displayName: "Ada Lovelace" },
          { id: "bea", username: "bea", displayName: "Bea" },
        ],
      },
    ],
    selfId: "me",
  });

  it("lists joined communities, their visible channels, then conversations", () => {
    expect(places.map((place) => place.id)).toEqual([
      "community:com-design",
      "channel:ch-general",
      "channel:ch-specs",
      "channel:ch-lounge",
      "community:com-lab",
      "conversation:dm-ada",
      "conversation:group-review",
    ]);
    expect(places.find((place) => place.id === "channel:ch-specs")).toMatchObject({
      badge: "Forum",
      hint: "Design · Private forum",
      href: "/c/com-design/channels/ch-specs",
    });
    expect(places.find((place) => place.id === "channel:ch-lounge")?.badge).toBe("Voice");
    expect(places.find((place) => place.id === "community:com-lab")?.hint).toBe("Private community");
    expect(places.find((place) => place.id === "conversation:dm-ada")).toMatchObject({
      title: "Ada Lovelace",
      badge: "Direct",
      href: "/dm/dm-ada",
    });
    expect(places.find((place) => place.id === "conversation:group-review")?.title).toBe("Review");
  });

  it("omits a channel that was not in the visible list and omits the signed-in user from a title", () => {
    expect(places.some((place) => place.title === "secret")).toBe(false);
    expect(places.find((place) => place.id === "conversation:dm-ada")?.title).not.toContain("Sam");
    expect(places.find((place) => place.id === "conversation:dm-ada")?.search).not.toContain("sam");
  });

  it("matches a channel by name, hash, community, or type and ranks an exact title first", () => {
    expect(filterPlaces(places, "general").places.map((place) => place.id)).toEqual(["channel:ch-general"]);
    expect(filterPlaces(places, "#lounge").places.map((place) => place.id)).toEqual(["channel:ch-lounge"]);
    expect(filterPlaces(places, "design voice").places.map((place) => place.id)).toEqual(["channel:ch-lounge"]);
    const designMatches = filterPlaces(places, "design").places.map((place) => place.id);
    expect(designMatches[0]).toBe("community:com-design");
    expect(designMatches).toContain("channel:ch-general");
  });

  it("matches a conversation by the other person's name or username and by the group name", () => {
    expect(filterPlaces(places, "ada").places.map((place) => place.id)).toEqual([
      "conversation:dm-ada",
      "conversation:group-review",
    ]);
    expect(filterPlaces(places, "bea").places.map((place) => place.id)).toEqual(["conversation:group-review"]);
    expect(filterPlaces(places, "review").places[0]?.id).toBe("conversation:group-review");
  });

  it("returns nothing when the query matches no place the caller can open", () => {
    expect(filterPlaces(places, "missing").places).toEqual([]);
    expect(filterPlaces(places, "#").places.map((place) => place.id)).toEqual(places.map((place) => place.id));
  });

  it("caps the list and says when more places were left out", () => {
    const many = buildPlaces({
      communities: Array.from({ length: 50 }, (_, index) => ({
        id: `c${index}`,
        name: `Community ${index}`,
        visibility: "public" as const,
      })),
      communityChannels: [],
      conversations: [],
    });
    const filtered = filterPlaces(many, "");
    expect(filtered.places).toHaveLength(40);
    expect(filtered.truncated).toBe(true);
    expect(filtered.places[0]?.title).toBe("Community 0");
  });
});

describe("quick switcher chord", () => {
  const base = { key: "k", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false };

  it("accepts Ctrl+K and Command+K", () => {
    expect(isQuickSwitcherChord(base)).toBe(true);
    expect(isQuickSwitcherChord({ ...base, key: "K", ctrlKey: false, metaKey: true })).toBe(true);
  });

  it("ignores a plain K, repeats, and chords with Alt, Shift, or both modifiers", () => {
    expect(isQuickSwitcherChord({ ...base, ctrlKey: false })).toBe(false);
    expect(isQuickSwitcherChord({ ...base, repeat: true })).toBe(false);
    expect(isQuickSwitcherChord({ ...base, altKey: true })).toBe(false);
    expect(isQuickSwitcherChord({ ...base, shiftKey: true })).toBe(false);
    expect(isQuickSwitcherChord({ ...base, metaKey: true })).toBe(false);
    expect(isQuickSwitcherChord({ ...base, isComposing: true })).toBe(false);
    expect(isQuickSwitcherChord({ ...base, key: "p" })).toBe(false);
  });

  it("labels the chord for the platform", () => {
    expect(shortcutLabel("MacIntel")).toBe("⌘K");
    expect(shortcutLabel("iPhone")).toBe("⌘K");
    expect(shortcutLabel("Win32")).toBe("Ctrl+K");
    expect(shortcutLabel("Linux x86_64")).toBe("Ctrl+K");
  });
});
