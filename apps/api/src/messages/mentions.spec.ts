import { describe, expect, it } from "vitest";
import { parseMentionUsernames } from "./mentions";

describe("parseMentionUsernames", () => {
  it("keeps unique usernames and skips emails and short names", () => {
    expect(parseMentionUsernames("hi @Ada @ada and user@ada.com @ab @someone_else")).toEqual([
      "ada",
      "someone_else",
    ]);
  });
});
