import type { MessageView } from "@7chat/types";
import { describe, expect, it } from "vitest";
import { appendNewer, prependOlder, upsertJumpMessage, windowFromPage } from "./jump-window";

function message(id: string): MessageView {
  return {
    id,
    conversationId: "c1",
    author: {
      id: "u1",
      username: "ada",
      displayName: "Ada",
      bio: "",
      status: "online",
      preference: "online",
      customStatus: null,
      pronouns: null,
      accentColor: "#c4a35a",
      avatarUrl: null,
      bannerUrl: null,
      bot: false,
    },
    content: id,
    deleted: false,
    replyTo: null,
    mentions: [],
    attachments: [],
    reactions: [],
    poll: null,
    thread: null,
    bookmarked: false,
    pinned: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    editedAt: null,
    webhook: null,
  };
}

describe("jump window", () => {
  it("loads older and newer pages without duplicating the target", () => {
    const start = windowFromPage({ messages: [message("b")], nextCursor: "b", newerCursor: "b" });
    const older = prependOlder(start, { messages: [message("a"), message("b")], nextCursor: null, newerCursor: null });
    expect(older.messages.map((item) => item.id)).toEqual(["a", "b"]);
    const newer = appendNewer(older, { messages: [message("b"), message("c")], nextCursor: "b", newerCursor: null });
    expect(newer.messages.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(newer.nextCursor).toBeNull();
    expect(newer.newerCursor).toBeNull();
  });

  it("appends a live message only when the window already includes the latest", () => {
    const latest = windowFromPage({ messages: [message("a")], nextCursor: null, newerCursor: null });
    expect(upsertJumpMessage(latest, message("b")).messages.map((item) => item.id)).toEqual(["a", "b"]);
    const jumped = windowFromPage({ messages: [message("a")], nextCursor: null, newerCursor: "a" });
    expect(upsertJumpMessage(jumped, message("b")).messages.map((item) => item.id)).toEqual(["a"]);
  });
});
