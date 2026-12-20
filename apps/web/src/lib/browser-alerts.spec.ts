import { QueryClient } from "@tanstack/react-query";
import type { ConversationDetail, MessageView, PublicProfile } from "@7chat/types";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  alertExcerpt,
  browserAlertGate,
  buildDirectMessageAlert,
  buildMentionAlert,
  claimAlertMessage,
  considerDirectMessageAlert,
  considerMentionAlert,
  disableBrowserAlerts,
  enableBrowserAlerts,
  loadConversationAlertFacts,
  presentBrowserAlert,
  readBrowserAlertsEnabled,
  readNotificationPermission,
  resetConversationAlertMemory,
  shouldDisplayBrowserAlert,
  writeBrowserAlertsEnabled,
  type BrowserAlert,
  type BrowserAlertGate,
  type MentionAlertSource,
} from "./browser-alerts";

const openGate: BrowserAlertGate = {
  enabled: true,
  permission: "granted",
  pageHidden: true,
  doNotDisturb: false,
};

function author(id: string, displayName = id): PublicProfile {
  return {
    id,
    username: id,
    displayName,
    bio: "",
    status: "online",
    preference: "online",
    customStatus: null,
    pronouns: null,
    accentColor: "#c4a35a",
    avatarUrl: null,
    bannerUrl: null,
    bot: false,
  };
}

function message(overrides: Partial<MessageView> & Pick<MessageView, "id">): MessageView {
  return {
    conversationId: "dm-1",
    author: author("pal", "Pal"),
    content: "hello",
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

function mention(overrides: Partial<MentionAlertSource> = {}): MentionAlertSource {
  return {
    id: "note-1",
    kind: "mention",
    title: "Pal mentioned you",
    body: "hello @owner",
    messageId: "message-1",
    conversationId: "channel-1",
    communityId: "community-1",
    channelId: "general",
    ...overrides,
  };
}

function detail(kind: ConversationDetail["kind"], muted: boolean): ConversationDetail {
  return {
    id: "dm-1",
    kind,
    name: null,
    communityId: null,
    channelId: null,
    canSend: true,
    canPin: true,
    muted,
    members: [],
    unreadCount: 0,
  };
}

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}

describe("browser alert permission", () => {
  it("stores the choice without asking the browser", () => {
    const storage = memoryStorage();
    expect(readBrowserAlertsEnabled(storage)).toBe(false);
    writeBrowserAlertsEnabled(storage, true);
    expect(readBrowserAlertsEnabled(storage)).toBe(true);
    disableBrowserAlerts(storage);
    expect(readBrowserAlertsEnabled(storage)).toBe(false);
  });

  it("maps prompt to default and does not treat an unknown value as denied", () => {
    expect(readNotificationPermission(undefined)).toBe("unsupported");
    expect(readNotificationPermission({ permission: "prompt" })).toBe("default");
    expect(readNotificationPermission({ permission: "default" })).toBe("default");
    expect(readNotificationPermission({ permission: "granted" })).toBe("granted");
    expect(readNotificationPermission({ permission: "denied" })).toBe("denied");
  });

  it("requests permission only when the site has not been asked", async () => {
    const storage = memoryStorage();
    const requestPermission = vi.fn(async () => "granted" as const);
    await expect(
      enableBrowserAlerts({ permission: "default", requestPermission, storage }),
    ).resolves.toBe("granted");
    expect(requestPermission).toHaveBeenCalledOnce();
    expect(readBrowserAlertsEnabled(storage)).toBe(true);

    requestPermission.mockClear();
    await enableBrowserAlerts({ permission: "granted", requestPermission, storage });
    await enableBrowserAlerts({ permission: "denied", requestPermission, storage });
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("leaves the choice off when the prompt is dismissed", async () => {
    const storage = memoryStorage();
    const next = await enableBrowserAlerts({
      permission: "default",
      requestPermission: async () => "default",
      storage,
    });
    expect(next).toBe("default");
    expect(readBrowserAlertsEnabled(storage)).toBe(false);
  });
});

describe("browser alert gate", () => {
  it("requires an enabled hidden tab with permission, and honors do not disturb", () => {
    expect(shouldDisplayBrowserAlert(openGate)).toBe(true);
    expect(shouldDisplayBrowserAlert({ ...openGate, enabled: false })).toBe(false);
    expect(shouldDisplayBrowserAlert({ ...openGate, permission: "default" })).toBe(false);
    expect(shouldDisplayBrowserAlert({ ...openGate, permission: "denied" })).toBe(false);
    expect(shouldDisplayBrowserAlert({ ...openGate, pageHidden: false })).toBe(false);
    expect(shouldDisplayBrowserAlert({ ...openGate, doNotDisturb: true })).toBe(false);
    expect(browserAlertGate({ enabled: true, permission: "granted", pageHidden: true, status: "dnd" }).doNotDisturb).toBe(true);
    expect(browserAlertGate({ enabled: true, permission: "granted", pageHidden: true, status: "idle" }).doNotDisturb).toBe(false);
    expect(browserAlertGate({ enabled: true, permission: "granted", pageHidden: true, status: "offline" }).doNotDisturb).toBe(false);
  });
});

describe("browser alert content", () => {
  it("builds a mention alert and skips replies and friend requests", () => {
    expect(buildMentionAlert(mention())).toMatchObject({
      messageId: "message-1",
      title: "Pal mentioned you",
      body: "hello @owner",
      path: "/c/community-1/channels/general?message=message-1",
      tag: "mention:channel-1",
    });
    expect(buildMentionAlert(mention({ communityId: null, channelId: null, conversationId: "dm-1" }))?.path).toBe(
      "/dm/dm-1?message=message-1",
    );
    expect(buildMentionAlert(mention({ kind: "reply" }))).toBeNull();
    expect(buildMentionAlert(mention({ kind: "friend_request", conversationId: null, communityId: null, channelId: null }))).toBeNull();
  });

  it("builds a direct-message alert and skips muted, group, own, and deleted messages", () => {
    const alert = buildDirectMessageAlert(message({ id: "m1", content: "ping" }), "me", { kind: "dm", muted: false });
    expect(alert).toMatchObject({ messageId: "m1", title: "Pal", body: "ping", path: "/dm/dm-1?message=m1", tag: "dm:dm-1" });
    expect(buildDirectMessageAlert(message({ id: "m1" }), "me", { kind: "dm", muted: true })).toBeNull();
    expect(buildDirectMessageAlert(message({ id: "m1" }), "me", { kind: "group", muted: false })).toBeNull();
    expect(buildDirectMessageAlert(message({ id: "m1" }), "me", { kind: "channel", muted: false })).toBeNull();
    expect(buildDirectMessageAlert(message({ id: "m1" }), "me", { kind: "thread", muted: false })).toBeNull();
    expect(buildDirectMessageAlert(message({ id: "m1", author: author("me") }), "me", { kind: "dm", muted: false })).toBeNull();
    expect(buildDirectMessageAlert(message({ id: "m1", deleted: true, content: null }), "me", { kind: "dm", muted: false })).toBeNull();
  });

  it("uses an attachment name when the message has no text, and keeps the excerpt short", () => {
    const alert = buildDirectMessageAlert(
      message({
        id: "m1",
        content: "   ",
        attachments: [
          { id: "a", filename: "notes.txt", contentType: "text/plain", sizeBytes: 4, scanStatus: "not_scanned", url: "/a" },
        ],
      }),
      "me",
      { kind: "dm", muted: false },
    );
    expect(alert?.body).toBe("notes.txt");
    expect(alertExcerpt(`  ${"a".repeat(200)}  `)).toHaveLength(138);
    expect(alertExcerpt("line\nbreak")).toBe("line break");
  });
});

describe("browser alert delivery", () => {
  const shown = () => {
    const alerts: BrowserAlert[] = [];
    return { alerts, show: (alert: BrowserAlert) => alerts.push(alert) };
  };

  it("shows one alert when a mention and the same direct message both arrive", async () => {
    const sink = shown();
    const claimed = new Set<string>();
    considerMentionAlert({
      notification: mention({ messageId: "message-1", conversationId: "dm-1", communityId: null, channelId: null }),
      gate: openGate,
      claimed,
      show: sink.show,
    });
    await considerDirectMessageAlert({
      message: message({ id: "message-1", conversationId: "dm-1" }),
      selfId: "me",
      gate: openGate,
      claimed,
      loadFacts: async () => ({ kind: "dm", muted: false }),
      show: sink.show,
    });
    expect(sink.alerts).toHaveLength(1);
    expect(sink.alerts[0]?.title).toBe("Pal mentioned you");
  });

  it("keeps the mention when the direct message lookup is still in flight", async () => {
    const sink = shown();
    const claimed = new Set<string>();
    let release: (facts: { kind: "dm"; muted: false }) => void = () => undefined;
    const pending = considerDirectMessageAlert({
      message: message({ id: "message-1" }),
      selfId: "me",
      gate: openGate,
      claimed,
      loadFacts: () =>
        new Promise((resolve) => {
          release = resolve;
        }),
      show: sink.show,
    });
    considerMentionAlert({
      notification: mention({ messageId: "message-1", conversationId: "dm-1", communityId: null, channelId: null }),
      gate: openGate,
      claimed,
      show: sink.show,
    });
    release({ kind: "dm", muted: false });
    await pending;
    expect(sink.alerts.map((alert) => alert.title)).toEqual(["Pal mentioned you"]);
  });

  it("does not look up a conversation while the tab is visible, in do not disturb, or for your own message", async () => {
    const loadFacts = vi.fn(async () => ({ kind: "dm" as const, muted: false }));
    const sink = shown();
    await considerDirectMessageAlert({
      message: message({ id: "m1" }),
      selfId: "me",
      gate: { ...openGate, pageHidden: false },
      claimed: new Set(),
      loadFacts,
      show: sink.show,
    });
    await considerDirectMessageAlert({
      message: message({ id: "m1" }),
      selfId: "me",
      gate: { ...openGate, doNotDisturb: true },
      claimed: new Set(),
      loadFacts,
      show: sink.show,
    });
    await considerDirectMessageAlert({
      message: message({ id: "m1", author: author("me") }),
      selfId: "me",
      gate: openGate,
      claimed: new Set(),
      loadFacts,
      show: sink.show,
    });
    expect(loadFacts).not.toHaveBeenCalled();
    expect(sink.alerts).toHaveLength(0);
  });

  it("skips a muted direct message and a channel message", async () => {
    const sink = shown();
    await considerDirectMessageAlert({
      message: message({ id: "m1" }),
      selfId: "me",
      gate: openGate,
      claimed: new Set(),
      loadFacts: async () => ({ kind: "dm", muted: true }),
      show: sink.show,
    });
    await considerDirectMessageAlert({
      message: message({ id: "m2", conversationId: "general" }),
      selfId: "me",
      gate: openGate,
      claimed: new Set(),
      loadFacts: async () => ({ kind: "channel", muted: false }),
      show: sink.show,
    });
    expect(sink.alerts).toHaveLength(0);
  });

  it("drops the oldest claimed id after the cap", () => {
    const claimed = new Set<string>();
    expect(claimAlertMessage(claimed, "first")).toBe(true);
    for (let index = 0; index < 200; index += 1) claimAlertMessage(claimed, `id-${index}`);
    expect(claimed.has("first")).toBe(false);
    expect(claimAlertMessage(claimed, "id-0")).toBe(false);
  });

  it("opens the conversation from the page notification and leaves the worker out of it", () => {
    const created: Array<{ title: string; body: string; tag: string; icon: string }> = [];
    let click: (() => void) | null = null;
    const closed = vi.fn();
    const open = vi.fn();
    presentBrowserAlert(buildMentionAlert(mention())!, open, (title, options) => {
      created.push({ title, ...options });
      return {
        close: closed,
        get onclick() {
          return click;
        },
        set onclick(value) {
          click = value;
        },
      };
    });
    expect(created).toEqual([
      {
        title: "Pal mentioned you",
        body: "hello @owner",
        tag: "mention:channel-1",
        icon: "/icon-192.png",
      },
    ]);
    click?.();
    expect(open).toHaveBeenCalledWith("/c/community-1/channels/general?message=message-1");
    expect(closed).toHaveBeenCalledOnce();
  });
});

describe("conversation facts for alerts", () => {
  beforeEach(() => resetConversationAlertMemory());

  it("uses a fresh direct-message cache and still refetches after mute invalidates it", async () => {
    const queryClient = new QueryClient();
    const load = vi.fn(async () => detail("dm", true));
    queryClient.setQueryData(["conversation", "dm-1"], detail("dm", false));
    await expect(loadConversationAlertFacts(queryClient, "dm-1", load)).resolves.toEqual({ kind: "dm", muted: false });
    expect(load).not.toHaveBeenCalled();

    await queryClient.invalidateQueries({ queryKey: ["conversation", "dm-1"] });
    await expect(loadConversationAlertFacts(queryClient, "dm-1", load)).resolves.toEqual({ kind: "dm", muted: true });
    expect(load).toHaveBeenCalledOnce();
  });

  it("does not fetch a group that is already in the conversation list", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(["conversations"], {
      conversations: [
        {
          id: "group-1",
          kind: "group",
          name: "Crew",
          members: [],
          unreadCount: 0,
          lastMessage: null,
        },
      ],
    });
    const load = vi.fn();
    await expect(loadConversationAlertFacts(queryClient, "group-1", load)).resolves.toEqual({ kind: "group", muted: false });
    await loadConversationAlertFacts(queryClient, "group-1", load);
    expect(load).not.toHaveBeenCalled();
  });

  it("remembers a channel so the next message does not fetch again", async () => {
    const queryClient = new QueryClient();
    const load = vi.fn(async () => detail("channel", false));
    await expect(loadConversationAlertFacts(queryClient, "general", load)).resolves.toEqual({ kind: "channel", muted: false });
    queryClient.removeQueries({ queryKey: ["conversation", "general"] });
    await loadConversationAlertFacts(queryClient, "general", load);
    expect(load).toHaveBeenCalledOnce();
  });

  it("returns null when the conversation cannot be read", async () => {
    const queryClient = new QueryClient();
    await expect(
      loadConversationAlertFacts(queryClient, "missing", async () => {
        throw new Error("nope");
      }),
    ).resolves.toBeNull();
  });
});
