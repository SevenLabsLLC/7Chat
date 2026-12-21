import { QueryClient } from "@tanstack/react-query";
import type { MessageView, PublicProfile } from "@7chat/types";
import { beforeEach, describe, expect, it } from "vitest";
import { appendMessage } from "@/lib/messages";
import { samePayload, settleFromCache, usePending, type PendingMessage } from "@/lib/pending";

const author = (id: string): PublicProfile => ({
  id,
  username: id,
  displayName: id,
  bio: "",
  status: "online",
  preference: "online",
  customStatus: null,
  pronouns: null,
  accentColor: "#c4a35a",
  avatarUrl: null,
  bannerUrl: null,
  bot: false,
});

function message(overrides: Partial<MessageView> & Pick<MessageView, "id" | "content">): MessageView {
  return {
    conversationId: "c1",
    author: author("me"),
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
    ...overrides,
  };
}

function pending(overrides: Partial<PendingMessage> = {}): PendingMessage {
  return {
    localId: "local-1",
    conversationId: "c1",
    content: "hello",
    files: [],
    reply: null,
    status: "sending",
    error: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("pending messages", () => {
  beforeEach(() => {
    usePending.setState({ items: [] });
  });

  it("treats empty content as the same payload", () => {
    expect(samePayload({ content: null, files: [{ id: "a" }] }, { content: "", attachments: [{ id: "a" }] })).toBe(true);
    expect(samePayload({ content: "hello", files: [] }, { content: "other", attachments: [] })).toBe(false);
  });

  it("removes only the matching in-flight row for the author", () => {
    usePending.getState().add(pending({ localId: "a", content: "hello" }));
    usePending.getState().add(pending({ localId: "b", content: "hello" }));
    usePending.getState().add(pending({ localId: "c", content: "hello", status: "failed" }));
    usePending.getState().settle(message({ id: "m1", content: "hello", author: author("other") }), "me");
    expect(usePending.getState().items.map((item) => item.localId)).toEqual(["a", "b", "c"]);
    usePending.getState().settle(message({ id: "m1", content: "hello" }), "me");
    expect(usePending.getState().items.map((item) => item.localId)).toEqual(["b", "c"]);
  });

  it("drops a pending row once the refetched history contains it", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(["messages", "c1"], {
      pages: [{ messages: [message({ id: "m1", content: "hello" })], nextCursor: null, newerCursor: null }],
      pageParams: [undefined],
    });
    usePending.getState().add(pending());
    settleFromCache(queryClient, "me");
    expect(usePending.getState().items).toEqual([]);
  });

  it("does not list the same message twice", () => {
    const queryClient = new QueryClient();
    const saved = message({ id: "m1", content: "hello" });
    appendMessage(queryClient, saved);
    appendMessage(queryClient, { ...saved, content: "hello edited" });
    const data = queryClient.getQueryData<{ pages: { messages: MessageView[] }[] }>(["messages", "c1"]);
    expect(data?.pages[0]?.messages.map((item) => item.content)).toEqual(["hello edited"]);
  });
});
