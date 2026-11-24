import type { InfiniteData } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import type { MessagePage, MessageView } from "@7chat/types";

export function appendMessage(queryClient: QueryClient, message: MessageView) {
  queryClient.setQueryData<InfiniteData<MessagePage>>(["messages", message.conversationId], (current) => {
    if (!current) {
      return {
        pages: [{ messages: [message], nextCursor: null }],
        pageParams: [undefined],
      };
    }
    const exists = current.pages.some((page) => page.messages.some((item) => item.id === message.id));
    if (exists) {
      return {
        ...current,
        pages: current.pages.map((page) => ({
          ...page,
          messages: page.messages.map((item) => (item.id === message.id ? message : item)),
        })),
      };
    }
    return {
      ...current,
      pages: current.pages.map((page, index) =>
        index === 0 ? { ...page, messages: [...page.messages, message] } : page,
      ),
    };
  });
}

export function patchMessage(queryClient: QueryClient, message: MessageView) {
  queryClient.setQueryData<InfiniteData<MessagePage>>(["messages", message.conversationId], (current) => {
    if (!current) return current;
    return {
      ...current,
      pages: current.pages.map((page) => ({
        ...page,
        messages: page.messages.map((item) => (item.id === message.id ? message : item)),
      })),
    };
  });
}

export function tombstoneMessage(queryClient: QueryClient, conversationId: string, messageId: string) {
  queryClient.setQueryData<InfiniteData<MessagePage>>(["messages", conversationId], (current) => {
    if (!current) return current;
    return {
      ...current,
      pages: current.pages.map((page) => ({
        ...page,
        messages: page.messages.map((item) =>
          item.id === messageId ? { ...item, deleted: true, content: null } : item,
        ),
      })),
    };
  });
}
