import { describe, expect, it } from "vitest";
import { mediaUrl } from "./media";

describe("mediaUrl", () => {
  it("leaves an https URL alone and adds a size to a stored image", () => {
    expect(mediaUrl("https://example.com/a.png", 64)).toBe("https://example.com/a.png");
    expect(mediaUrl("/api/v1/media/users/abc/avatar", 64)).toBe("/api/v1/media/users/abc/avatar?size=64");
    expect(mediaUrl(null, 64)).toBeUndefined();
  });
});
