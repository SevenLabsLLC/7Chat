import { describe, expect, it } from "vitest";
import { channelMessagePath, conversationMessagePath, withMessage } from "./message-path";

describe("message paths", () => {
  it("adds a message query without dropping an existing thread query", () => {
    expect(withMessage("/c/c1/channels/ch1", "m1")).toBe("/c/c1/channels/ch1?message=m1");
    expect(withMessage("/c/c1/channels/ch1?thread=t1", "m1")).toBe("/c/c1/channels/ch1?thread=t1&message=m1");
    expect(withMessage("/dm/d1", null)).toBe("/dm/d1");
  });

  it("builds channel and conversation jump links", () => {
    expect(channelMessagePath("c1", "ch1", { threadId: "t1", messageId: "m1" })).toBe(
      "/c/c1/channels/ch1?thread=t1&message=m1",
    );
    expect(conversationMessagePath("d1", "m2")).toBe("/dm/d1?message=m2");
  });
});
