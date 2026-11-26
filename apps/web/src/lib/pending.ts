import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { AttachmentView, MessagePage, MessageView } from "@7chat/types";
import { create } from "zustand";

export interface PendingMessage {
  localId: string;
  conversationId: string;
  content: string | null;
  files: AttachmentView[];
  reply: { id: string; authorName: string } | null;
  status: "sending" | "failed";
  error: string | null;
  createdAt: string;
}

interface PendingState {
  items: PendingMessage[];
  add: (item: PendingMessage) => void;
  markFailed: (localId: string, error: string) => void;
  remove: (localId: string) => void;
  /** Drop the oldest in-flight row that is this user's echo of the saved message. */
  settle: (message: MessageView, selfId: string) => void;
}

export function messageText(value: string | null | undefined): string {
  return (value ?? "").trim();
}

export function samePayload(
  pending: { content: string | null; files: { id: string }[] },
  message: { content: string | null; attachments: { id: string }[] },
): boolean {
  if (messageText(pending.content) !== messageText(message.content)) return false;
  if (pending.files.length !== message.attachments.length) return false;
  const ids = new Set(message.attachments.map((file) => file.id));
  return pending.files.every((file) => ids.has(file.id));
}

export const usePending = create<PendingState>((set) => ({
  items: [],
  add: (item) => set((state) => ({ items: [...state.items, item] })),
  markFailed: (localId, error) =>
    set((state) => ({
      items: state.items.map((item) => (item.localId === localId ? { ...item, status: "failed" as const, error } : item)),
    })),
  remove: (localId) => set((state) => ({ items: state.items.filter((item) => item.localId !== localId) })),
  settle: (message, selfId) =>
    set((state) => {
      if (message.author.id !== selfId) return state;
      const index = state.items.findIndex(
        (item) => item.conversationId === message.conversationId && item.status === "sending" && samePayload(item, message),
      );
      if (index < 0) return state;
      return { items: state.items.filter((_, itemIndex) => itemIndex !== index) };
    }),
}));

/** After a reconnect refetch, drop in-flight rows the server already stored. */
export function settleFromCache(queryClient: QueryClient, selfId: string) {
  const entries = queryClient.getQueriesData<InfiniteData<MessagePage>>({ queryKey: ["messages"] });
  for (const [, data] of entries) {
    if (!data) continue;
    for (const page of data.pages) {
      for (const message of page.messages) usePending.getState().settle(message, selfId);
    }
  }
}
