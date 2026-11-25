import type { MessageView, PollUpdateEvent, ReactionUpdateEvent, RealtimePresenceEvent, RealtimeTypingEvent, ThreadUpdateEvent, VoiceChangedEvent } from "@7chat/types";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { appendMessage, patchMessage, patchPoll, patchReactions, patchThread, tombstoneMessage } from "@/lib/messages";
import { useSession } from "@/stores/session";
import { useLivePresence, useTyping } from "@/stores/presence";

interface RealtimeValue {
  socket: Socket | null;
  connected: boolean;
}

const RealtimeContext = createContext<RealtimeValue>({ socket: null, connected: false });

export function useRealtime() {
  return useContext(RealtimeContext);
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const userId = useSession((state) => state.user?.id);
  const queryClient = useQueryClient();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const next = io({
      path: "/socket.io",
      withCredentials: true,
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 5000,
      transports: ["websocket", "polling"],
    });
    setSocket(next);
    const setStatus = useLivePresence.getState().setStatus;
    const pushTyping = useTyping.getState().push;
    const clearTyping = useTyping.getState().clear;

    next.on("connect", () => {
      setConnected(true);
      void queryClient.invalidateQueries({ queryKey: ["members"] });
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
    });
    next.on("disconnect", () => setConnected(false));
    next.on("message:create", (payload: { message: MessageView }) => {
      appendMessage(queryClient, payload.message);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      void queryClient.invalidateQueries({ queryKey: ["community"] });
    });
    next.on("message:update", (payload: { message: MessageView }) => {
      patchMessage(queryClient, payload.message);
    });
    next.on("message:delete", (payload: { conversationId: string; messageId: string }) => {
      tombstoneMessage(queryClient, payload.conversationId, payload.messageId);
    });
    next.on("reaction:update", (payload: ReactionUpdateEvent) => {
      patchReactions(queryClient, payload.conversationId, payload.messageId, payload.reactions);
    });
    next.on("poll:update", (payload: PollUpdateEvent) => {
      patchPoll(queryClient, payload, userId);
    });
    next.on("thread:update", (payload: ThreadUpdateEvent) => {
      patchThread(queryClient, payload, userId);
      void queryClient.invalidateQueries({ queryKey: ["threads"] });
    });
    next.on("notification:create", () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    });
    next.on("voice:changed", (_payload: VoiceChangedEvent) => {
      void queryClient.invalidateQueries({ queryKey: ["voice"] });
    });
    next.on("presence", (payload: RealtimePresenceEvent) => {
      setStatus(payload.userId, payload.status);
      void queryClient.invalidateQueries({ queryKey: ["members"] });
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
    });
    next.on("typing", (payload: RealtimeTypingEvent) => {
      if (payload.userId === userId) return;
      if (payload.active) {
        pushTyping({
          conversationId: payload.conversationId,
          userId: payload.userId,
          displayName: payload.displayName,
          until: Date.now() + 5000,
        });
      } else {
        clearTyping(payload.conversationId, payload.userId);
      }
    });

    const pulse = window.setInterval(() => next.emit("presence:ping"), 25_000);
    return () => {
      window.clearInterval(pulse);
      next.close();
      setSocket(null);
      setConnected(false);
    };
  }, [queryClient, userId]);

  return <RealtimeContext.Provider value={{ socket, connected }}>{children}</RealtimeContext.Provider>;
}
