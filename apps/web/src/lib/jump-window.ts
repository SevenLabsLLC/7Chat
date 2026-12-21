import type { MessagePage, MessageView } from "@7chat/types";

export interface JumpWindow {
  messages: MessageView[];
  nextCursor: string | null;
  newerCursor: string | null;
}

export function windowFromPage(page: MessagePage): JumpWindow {
  return {
    messages: page.messages,
    nextCursor: page.nextCursor,
    newerCursor: page.newerCursor ?? null,
  };
}

export function prependOlder(window: JumpWindow, page: MessagePage): JumpWindow {
  const seen = new Set(window.messages.map((item) => item.id));
  const older = page.messages.filter((item) => !seen.has(item.id));
  return {
    messages: [...older, ...window.messages],
    nextCursor: page.nextCursor,
    newerCursor: window.newerCursor,
  };
}

export function appendNewer(window: JumpWindow, page: MessagePage): JumpWindow {
  const seen = new Set(window.messages.map((item) => item.id));
  const newer = page.messages.filter((item) => !seen.has(item.id));
  return {
    messages: [...window.messages, ...newer],
    nextCursor: window.nextCursor,
    newerCursor: page.newerCursor ?? null,
  };
}

export function upsertJumpMessage(window: JumpWindow, message: MessageView): JumpWindow {
  const exists = window.messages.some((item) => item.id === message.id);
  if (exists) {
    return {
      ...window,
      messages: window.messages.map((item) =>
        item.id === message.id ? { ...message, bookmarked: item.bookmarked } : item,
      ),
    };
  }
  if (window.newerCursor) return window;
  return { ...window, messages: [...window.messages, message] };
}
