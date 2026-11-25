import { describe, expect, it } from "vitest";
import { excerptForAudit, keywordHit, normalizeKeyword } from "./keywords";

describe("keyword list", () => {
  it("folds case and matches a substring", () => {
    expect(normalizeKeyword("  Spam   Word ")).toBe("spam word");
    expect(keywordHit("This has Spam Word inside", ["spam word"])).toBe("spam word");
    expect(keywordHit("nothing here", ["spam word"])).toBeNull();
  });

  it("keeps audit excerpts short", () => {
    expect(excerptForAudit("a".repeat(90)).length).toBeLessThanOrEqual(80);
  });
});
