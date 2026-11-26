import { describe, expect, it } from "vitest";
import { activeMention, applyMention, insertText } from "@/lib/composer-text";

describe("composer text", () => {
  it("inserts over a selection and stops at the limit", () => {
    expect(insertText("hello", 5, 5, "!")).toEqual({ value: "hello!", caret: 6 });
    expect(insertText("abcd", 1, 3, "XYZ", 4)).toEqual({ value: "aXYd", caret: 3 });
  });

  it("finds a mention token at the caret and ignores emails", () => {
    expect(activeMention("hi @ad", 6)).toEqual({ start: 3, query: "ad" });
    expect(activeMention("hi @ad", 2)).toBeNull();
    expect(activeMention("user@ada.com", 8)).toBeNull();
    expect(activeMention("see @1abc", 9)).toBeNull();
    expect(activeMention("(@ada", 5)).toEqual({ start: 1, query: "ada" });
  });

  it("replaces the typed token with the username", () => {
    expect(applyMention("hi @ad", 3, 6, "ada")).toEqual({ value: "hi @ada ", caret: 8 });
  });
});
