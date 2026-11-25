import { describe, expect, it } from "vitest";
import { channelRoomName, conversationRoomName } from "./voice-rooms";

describe("voice room names", () => {
  it("keeps channel and conversation rooms distinct", () => {
    expect(channelRoomName("abc")).toBe("ch-abc");
    expect(conversationRoomName("abc")).toBe("cv-abc");
    expect(channelRoomName("abc")).not.toBe(conversationRoomName("abc"));
  });
});
