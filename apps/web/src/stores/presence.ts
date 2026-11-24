import type { PresenceStatus } from "@7chat/types";
import { create } from "zustand";

interface PresenceState {
  byUser: Record<string, PresenceStatus>;
  setStatus: (userId: string, status: PresenceStatus) => void;
}

export const useLivePresence = create<PresenceState>((set) => ({
  byUser: {},
  setStatus: (userId, status) =>
    set((state) => ({ byUser: { ...state.byUser, [userId]: status } })),
}));

export interface TypingNotice {
  conversationId: string;
  userId: string;
  displayName: string;
  until: number;
}

interface TypingState {
  notices: TypingNotice[];
  push: (notice: TypingNotice) => void;
  clear: (conversationId: string, userId: string) => void;
}

export const useTyping = create<TypingState>((set) => ({
  notices: [],
  push: (notice) =>
    set((state) => ({
      notices: [...state.notices.filter((item) => !(item.conversationId === notice.conversationId && item.userId === notice.userId)), notice],
    })),
  clear: (conversationId, userId) =>
    set((state) => ({
      notices: state.notices.filter((item) => !(item.conversationId === conversationId && item.userId === userId)),
    })),
}));
