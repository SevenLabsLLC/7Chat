import type { InfiniteData } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import type { MessagePage, MessageView, PollUpdateEvent, PollView, ReactionSummary, ThreadUpdateEvent } from "@7chat/types";

export function appendMessage(queryClient: QueryClient, message: MessageView) {
  queryClient.setQueryData<InfiniteData<MessagePage>>(["messages", message.conversationId], (current) => {
    if (!current) {
      return {
        pages: [{ messages: [message], nextCursor: null, newerCursor: null }],
        pageParams: [undefined],
      };
    }
    const exists = current.pages.some((page) => page.messages.some((item) => item.id === message.id));
    if (exists) {
      return {
        ...current,
        pages: current.pages.map((page) => ({
          ...page,
          messages: page.messages.map((item) =>
            item.id === message.id ? { ...message, bookmarked: item.bookmarked, pinned: message.pinned } : item,
          ),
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
        messages: page.messages.map((item) =>
          item.id === message.id ? { ...message, bookmarked: item.bookmarked } : item,
        ),
      })),
    };
  });
}

export function patchReactions(
  queryClient: QueryClient,
  conversationId: string,
  messageId: string,
  reactions: ReactionSummary[],
) {
  queryClient.setQueryData<InfiniteData<MessagePage>>(["messages", conversationId], (current) => {
    if (!current) return current;
    return {
      ...current,
      pages: current.pages.map((page) => ({
        ...page,
        messages: page.messages.map((item) => (item.id === messageId ? { ...item, reactions } : item)),
      })),
    };
  });
}

export function applyPoll(queryClient: QueryClient, conversationId: string, poll: PollView) {
  queryClient.setQueryData<InfiniteData<MessagePage>>(["messages", conversationId], (current) => {
    if (!current) return current;
    return {
      ...current,
      pages: current.pages.map((page) => ({
        ...page,
        messages: page.messages.map((item) => (item.poll?.id === poll.id ? { ...item, poll } : item)),
      })),
    };
  });
}

export function patchPoll(queryClient: QueryClient, event: PollUpdateEvent, currentUserId: string) {
  queryClient.setQueryData<InfiniteData<MessagePage>>(["messages", event.conversationId], (current) => {
    if (!current) return current;
    return {
      ...current,
      pages: current.pages.map((page) => ({
        ...page,
        messages: page.messages.map((item) => {
          if (item.id !== event.messageId || !item.poll) return item;
          const myOptionId = event.actorId === currentUserId ? event.optionId : item.poll.myOptionId;
          return { ...item, poll: { ...event.poll, myOptionId } };
        }),
      })),
    };
  });
}

export function patchThread(queryClient: QueryClient, event: ThreadUpdateEvent, currentUserId: string) {
  queryClient.setQueryData<InfiniteData<MessagePage>>(["messages", event.parentConversationId], (current) => {
    if (!current) return current;
    return {
      ...current,
      pages: current.pages.map((page) => ({
        ...page,
        messages: page.messages.map((item) => {
          if (item.id !== event.parentMessageId) return item;
          const previous = item.thread?.unreadCount ?? 0;
          const unreadCount = event.authorId === currentUserId ? previous : previous + (item.thread ? 1 : 0);
          return {
            ...item,
            thread: { id: event.threadId, replyCount: event.replyCount, unreadCount: item.thread ? unreadCount : 0 },
          };
        }),
      })),
    };
  });
}

export function setPinned(queryClient: QueryClient, conversationId: string, messageId: string, pinned: boolean) {
  queryClient.setQueryData<InfiniteData<MessagePage>>(["messages", conversationId], (current) => {
    if (!current) return current;
    return {
      ...current,
      pages: current.pages.map((page) => ({
        ...page,
        messages: page.messages.map((item) => (item.id === messageId ? { ...item, pinned } : item)),
      })),
    };
  });
}

export function setBookmarked(queryClient: QueryClient, conversationId: string, messageId: string, bookmarked: boolean) {
  queryClient.setQueryData<InfiniteData<MessagePage>>(["messages", conversationId], (current) => {
    if (!current) return current;
    return {
      ...current,
      pages: current.pages.map((page) => ({
        ...page,
        messages: page.messages.map((item) => (item.id === messageId ? { ...item, bookmarked } : item)),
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
          item.id === messageId ? { ...item, deleted: true, content: null, pinned: false } : item,
        ),
      })),
    };
  });
}
