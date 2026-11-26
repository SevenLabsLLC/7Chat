import type { PublicProfile } from "@7chat/types";
import { describe, expect, it } from "vitest";
import { filterMentionPeople } from "@/lib/mentions";

function person(username: string, displayName = username): PublicProfile {
  return {
    id: username,
    username,
    displayName,
    bio: "",
    status: "offline",
    preference: "online",
    customStatus: null,
    pronouns: null,
    accentColor: "#888888",
    avatarUrl: null,
    bannerUrl: null,
    bot: false,
  };
}

describe("filterMentionPeople", () => {
  const people = [person("ada", "Ada Lovelace"), person("alan", "Alan"), person("grace", "Grace")];

  it("prefers a username prefix and caps the list", () => {
    expect(filterMentionPeople(people, "al").map((item) => item.username)).toEqual(["alan"]);
    expect(filterMentionPeople(people, "a").map((item) => item.username)).toEqual(["ada", "alan", "grace"]);
    expect(filterMentionPeople(people, "love").map((item) => item.username)).toEqual(["ada"]);
    expect(filterMentionPeople(people, "zzz")).toEqual([]);
    expect(filterMentionPeople(people, "").map((item) => item.username)).toEqual(["ada", "alan", "grace"]);
  });
});