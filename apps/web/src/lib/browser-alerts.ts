import type { QueryClient } from "@tanstack/react-query";
import type { ConversationDetail, ConversationSummary, MessageView, NotificationView, PresenceStatus } from "@7chat/types";

/** This browser only. The service worker does not read this key and does not store message text. */
export const BROWSER_ALERTS_STORAGE_KEY = "7chat-browser-alerts";

const FACT_STALE_MS = 5_000;
const CLAIM_LIMIT = 200;

export type BrowserAlertPermission = "default" | "granted" | "denied" | "unsupported";

export interface BrowserAlertGate {
  enabled: boolean;
  permission: BrowserAlertPermission;
  pageHidden: boolean;
  doNotDisturb: boolean;
}

export interface BrowserAlert {
  messageId: string;
  tag: string;
  title: string;
  body: string;
  path: string;
}

export interface MentionAlertSource {
  id: string;
  kind: NotificationView["kind"];
  title: string;
  body: string;
  messageId: string | null;
  conversationId: string | null;
  communityId: string | null;
  channelId: string | null;
}

export interface ConversationAlertFacts {
  kind: ConversationDetail["kind"];
  muted: boolean;
}

const nonDirectKinds = new Map<string, ConversationDetail["kind"]>();

export function resetConversationAlertMemory(): void {
  nonDirectKinds.clear();
}

export function readBrowserAlertsEnabled(storage: { getItem(key: string): string | null } | undefined): boolean {
  return storage?.getItem(BROWSER_ALERTS_STORAGE_KEY) === "on";
}

export function writeBrowserAlertsEnabled(
  storage: { setItem(key: string, value: string): void; removeItem(key: string): void },
  enabled: boolean,
): void {
  if (enabled) storage.setItem(BROWSER_ALERTS_STORAGE_KEY, "on");
  else storage.removeItem(BROWSER_ALERTS_STORAGE_KEY);
}

/**
 * Reads the current permission. Does not call requestPermission.
 * The Permissions API reports an unasked site as "prompt"; Notification.permission uses "default".
 */
export function readNotificationPermission(notification: { permission: string } | undefined): BrowserAlertPermission {
  if (!notification) return "unsupported";
  if (notification.permission === "granted") return "granted";
  if (notification.permission === "denied") return "denied";
  if (notification.permission === "default" || notification.permission === "prompt") return "default";
  return "default";
}

export function browserAlertGate(input: {
  enabled: boolean;
  permission: BrowserAlertPermission;
  pageHidden: boolean;
  status: PresenceStatus | null | undefined;
}): BrowserAlertGate {
  return {
    enabled: input.enabled,
    permission: input.permission,
    pageHidden: input.pageHidden,
    doNotDisturb: input.status === "dnd",
  };
}

export function shouldDisplayBrowserAlert(gate: BrowserAlertGate): boolean {
  return gate.enabled && gate.permission === "granted" && gate.pageHidden && !gate.doNotDisturb;
}

/**
 * Turns alerts on from an explicit control.
 * requestPermission runs only when the site has not been asked yet.
 */
export async function enableBrowserAlerts(input: {
  permission: BrowserAlertPermission;
  requestPermission: () => Promise<"default" | "granted" | "denied">;
  storage: { setItem(key: string, value: string): void; removeItem(key: string): void };
}): Promise<BrowserAlertPermission> {
  if (input.permission === "unsupported" || input.permission === "denied") return input.permission;
  const next = input.permission === "granted" ? "granted" : await input.requestPermission();
  if (next === "granted") writeBrowserAlertsEnabled(input.storage, true);
  if (next === "granted" || next === "denied" || next === "default") return next;
  return "default";
}

export function disableBrowserAlerts(storage: { setItem(key: string, value: string): void; removeItem(key: string): void }): void {
  writeBrowserAlertsEnabled(storage, false);
}

export function alertExcerpt(content: string): string {
  const flat = content.replace(/\s+/g, " ").trim();
  return flat.length > 140 ? `${flat.slice(0, 137)}…` : flat;
}

export function mentionAlertPath(
  notification: Pick<MentionAlertSource, "communityId" | "channelId" | "conversationId" | "messageId">,
): string | null {
  if (notification.communityId && notification.channelId) {
    const path = `/c/${notification.communityId}/channels/${notification.channelId}`;
    return notification.messageId ? `${path}?message=${encodeURIComponent(notification.messageId)}` : path;
  }
  if (notification.conversationId) {
    const path = `/dm/${notification.conversationId}`;
    return notification.messageId ? `${path}?message=${encodeURIComponent(notification.messageId)}` : path;
  }
  return null;
}

export function buildMentionAlert(notification: MentionAlertSource): BrowserAlert | null {
  if (notification.kind !== "mention") return null;
  const path = mentionAlertPath(notification);
  if (!path) return null;
  return {
    messageId: notification.messageId ?? notification.id,
    tag: `mention:${notification.conversationId ?? notification.id}`,
    title: notification.title,
    body: notification.body,
    path,
  };
}

export function buildDirectMessageAlert(message: MessageView, selfId: string, facts: ConversationAlertFacts): BrowserAlert | null {
  if (facts.kind !== "dm" || facts.muted) return null;
  if (message.deleted || message.author.id === selfId) return null;
  const text = alertExcerpt(message.content ?? "");
  const files = message.attachments.map((item) => item.filename).filter((name) => name.length > 0);
  const body = text || (files.length > 0 ? files.join(", ") : "New message");
  const title = message.webhook?.name || message.author.displayName || message.author.username;
  return {
    messageId: message.id,
    tag: `dm:${message.conversationId}`,
    title,
    body,
    path: `/dm/${message.conversationId}?message=${encodeURIComponent(message.id)}`,
  };
}

export function claimAlertMessage(claimed: Set<string>, messageId: string): boolean {
  if (claimed.has(messageId)) return false;
  claimed.add(messageId);
  if (claimed.size > CLAIM_LIMIT) {
    const oldest = claimed.values().next().value;
    if (oldest) claimed.delete(oldest);
  }
  return true;
}

export function considerMentionAlert(input: {
  notification: MentionAlertSource;
  gate: BrowserAlertGate;
  claimed: Set<string>;
  show: (alert: BrowserAlert) => void;
}): void {
  if (!shouldDisplayBrowserAlert(input.gate)) return;
  const alert = buildMentionAlert(input.notification);
  if (!alert) return;
  if (!claimAlertMessage(input.claimed, alert.messageId)) return;
  input.show(alert);
}

export async function considerDirectMessageAlert(input: {
  message: MessageView;
  selfId: string;
  gate: BrowserAlertGate;
  claimed: Set<string>;
  loadFacts: (conversationId: string) => Promise<ConversationAlertFacts | null>;
  show: (alert: BrowserAlert) => void;
}): Promise<void> {
  if (!shouldDisplayBrowserAlert(input.gate)) return;
  if (input.message.deleted || input.message.author.id === input.selfId) return;
  if (input.claimed.has(input.message.id)) return;
  const facts = await input.loadFacts(input.message.conversationId);
  if (!facts) return;
  const alert = buildDirectMessageAlert(input.message, input.selfId, facts);
  if (!alert) return;
  if (!claimAlertMessage(input.claimed, alert.messageId)) return;
  input.show(alert);
}

/**
 * Direct messages need the mute flag. Other kinds are remembered so a hidden tab
 * does not refetch a channel on every message. Message text is not stored here.
 */
export async function loadConversationAlertFacts(
  queryClient: QueryClient,
  conversationId: string,
  load: (id: string) => Promise<ConversationDetail>,
): Promise<ConversationAlertFacts | null> {
  const remembered = nonDirectKinds.get(conversationId);
  if (remembered) return { kind: remembered, muted: false };

  const listed = queryClient.getQueryData<{ conversations: ConversationSummary[] }>(["conversations"]);
  const summary = listed?.conversations.find((item) => item.id === conversationId);
  if (summary && summary.kind !== "dm") {
    nonDirectKinds.set(conversationId, summary.kind);
    return { kind: summary.kind, muted: false };
  }

  try {
    const fresh = await queryClient.fetchQuery({
      queryKey: ["conversation", conversationId],
      queryFn: () => load(conversationId),
      staleTime: FACT_STALE_MS,
    });
    if (fresh.kind !== "dm") nonDirectKinds.set(conversationId, fresh.kind);
    return { kind: fresh.kind, muted: fresh.muted };
  } catch {
    return null;
  }
}

export interface ShownBrowserAlert {
  close: () => void;
}

/** Shows an alert in this page. Callers pass the window Notification constructor, not a service worker. */
export function presentBrowserAlert(
  alert: BrowserAlert,
  open: (path: string) => void,
  create: (title: string, options: { body: string; tag: string; icon: string }) => ShownBrowserAlert,
): void {
  const notification = create(alert.title, {
    body: alert.body,
    tag: alert.tag,
    icon: "/icon-192.png",
  });
  const clickable = notification as ShownBrowserAlert & { onclick: (() => void) | null };
  clickable.onclick = () => {
    if (typeof window !== "undefined") window.focus();
    open(alert.path);
    notification.close();
  };
}
