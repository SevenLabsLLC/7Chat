import type { MessageView, NotificationView, PollUpdateEvent, ReactionUpdateEvent, RealtimePresenceEvent, RealtimeTypingEvent, ThreadUpdateEvent, VoiceChangedEvent } from "@7chat/types";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { io, type Socket } from "socket.io-client";
import {
  browserAlertGate,
  considerDirectMessageAlert,
  considerMentionAlert,
  loadConversationAlertFacts,
  presentBrowserAlert,
  readBrowserAlertsEnabled,
  readNotificationPermission,
  type BrowserAlert,
} from "@/lib/browser-alerts";
import { api } from "@/lib/api";
import { appendMessage, patchMessage, patchPoll, patchReactions, patchThread, setPinned, tombstoneMessage } from "@/lib/messages";
import { settleFromCache, usePending } from "@/lib/pending";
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

function liveAlertGate() {
  const notification = typeof Notification === "undefined" ? undefined : Notification;
  return browserAlertGate({
    enabled: readBrowserAlertsEnabled(typeof localStorage === "undefined" ? undefined : localStorage),
    permission: readNotificationPermission(notification),
    pageHidden: typeof document !== "undefined" && document.visibilityState === "hidden",
    status: useSession.getState().user?.status,
  });
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const userId = useSession((state) => state.user?.id);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const openAlert = useRef<(path: string) => void>(() => undefined);
  openAlert.current = (path) => navigate(path);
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

    let catchup: Promise<void> | null = null;
    let catchupToken = 0;
    let connects = 0;
    const afterCatchup = (work: () => void) => {
      const current = catchup;
      if (current) void current.then(work);
      else work();
    };

    next.on("connect", () => {
      setConnected(true);
      connects += 1;
      void queryClient.invalidateQueries({ queryKey: ["members"] });
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
      if (connects > 1) {
        const token = ++catchupToken;
        const pending = Promise.all([
          queryClient.invalidateQueries({ queryKey: ["messages"] }),
          queryClient.invalidateQueries({ queryKey: ["conversations"] }),
          queryClient.invalidateQueries({ queryKey: ["community"] }),
          queryClient.invalidateQueries({ queryKey: ["threads"] }),
          queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        ]).then(() => {
          settleFromCache(queryClient, userId);
        });
        catchup = pending;
        void pending.finally(() => {
          if (catchupToken === token) catchup = null;
        });
      }
    });
    next.on("disconnect", () => setConnected(false));
    const claimedAlerts = new Set<string>();
    const showAlert = (alert: BrowserAlert) => {
      if (typeof Notification === "undefined") return;
      try {
        presentBrowserAlert(alert, (path) => openAlert.current(path), (title, options) => new Notification(title, options));
      } catch {
        // The browser can revoke permission after the gate check. The in-app list still updates.
      }
    };
    next.on("message:create", (payload: { message: MessageView }) => {
      afterCatchup(() => {
        appendMessage(queryClient, payload.message);
        usePending.getState().settle(payload.message, userId);
        void queryClient.invalidateQueries({ queryKey: ["conversations"] });
        void queryClient.invalidateQueries({ queryKey: ["community"] });
        void considerDirectMessageAlert({
          message: payload.message,
          selfId: userId,
          gate: liveAlertGate(),
          claimed: claimedAlerts,
          loadFacts: (conversationId) => loadConversationAlertFacts(queryClient, conversationId, (id) => api.conversation(id)),
          show: showAlert,
        });
      });
    });
    next.on("message:update", (payload: { message: MessageView }) => {
      afterCatchup(() => patchMessage(queryClient, payload.message));
    });
    next.on("message:delete", (payload: { conversationId: string; messageId: string }) => {
      afterCatchup(() => {
        tombstoneMessage(queryClient, payload.conversationId, payload.messageId);
        void queryClient.invalidateQueries({ queryKey: ["pins", payload.conversationId] });
      });
    });
    next.on("pin:update", (payload: { conversationId: string; messageId: string; pinned: boolean }) => {
      afterCatchup(() => {
        setPinned(queryClient, payload.conversationId, payload.messageId, payload.pinned);
        void queryClient.invalidateQueries({ queryKey: ["pins", payload.conversationId] });
      });
    });
    next.on("reaction:update", (payload: ReactionUpdateEvent) => {
      afterCatchup(() => patchReactions(queryClient, payload.conversationId, payload.messageId, payload.reactions));
    });
    next.on("poll:update", (payload: PollUpdateEvent) => {
      afterCatchup(() => patchPoll(queryClient, payload, userId));
    });
    next.on("thread:update", (payload: ThreadUpdateEvent) => {
      afterCatchup(() => {
        patchThread(queryClient, payload, userId);
        void queryClient.invalidateQueries({ queryKey: ["threads"] });
      });
    });
    next.on("notification:create", (payload: { notification?: NotificationView }) => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      if (!payload?.notification) return;
      considerMentionAlert({
        notification: payload.notification,
        gate: liveAlertGate(),
        claimed: claimedAlerts,
        show: showAlert,
      });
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
