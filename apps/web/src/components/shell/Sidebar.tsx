import type { ChannelSummary } from "@7chat/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { NavLink, useNavigate, useParams } from "react-router-dom";
import { UserControls } from "@/components/shell/UserControls";
import { ContextMenu, contextMenuFromEvent, contextMenuFromKeyboard, type ContextMenuItem } from "@/components/ui/context-menu";
import { Dialog, Field, FormError } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { readCollapsedCategories, writeCollapsedCategories } from "@/lib/shell-prefs";
import { useSession } from "@/stores/session";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-11 items-center rounded-md px-3 py-2 text-sm ${isActive ? "bg-surface-2 text-foreground" : "text-muted hover:bg-surface hover:text-foreground"}`;

function CommunitiesButton() {
  const setNavOpen = useSession((state) => state.setNavOpen);
  return (
    <button
      type="button"
      className="mb-3 hidden min-h-11 w-full items-center rounded-md border px-3 text-left text-sm md:flex lg:hidden"
      onClick={() => setNavOpen(true)}
    >
      Communities
    </button>
  );
}

export function Sidebar() {
  const { communityId, channelId } = useParams();
  if (communityId) return <CommunitySidebar communityId={communityId} channelId={channelId} />;
  return <HomeSidebar />;
}

function HomeSidebar() {
  const user = useSession((state) => state.user);
  const setNavOpen = useSession((state) => state.setNavOpen);
  const queryClient = useQueryClient();
  const conversations = useQuery({ queryKey: ["conversations"], queryFn: () => api.conversations() });
  const [dialog, setDialog] = useState<"dm" | "group" | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; items: ContextMenuItem[]; label: string } | null>(null);

  return (
    <div className="flex h-full flex-col px-3 py-4">
      <CommunitiesButton />
      <p className="px-2 text-xs font-medium uppercase tracking-[0.16em] text-muted">Home</p>
      <nav className="mt-3 space-y-1" aria-label="Home" onClick={() => setNavOpen(false)}>
        <NavLink to="/" end className={linkClass}>
          Friends
        </NavLink>
        <NavLink to="/discover" className={linkClass}>
          Discover
        </NavLink>
        <NavLink to="/profile" className={linkClass}>
          Profile
        </NavLink>
        <NavLink to="/settings" className={linkClass}>
          Settings
        </NavLink>
        <NavLink to="/developers" className={linkClass}>
          Developers
        </NavLink>
        <NavLink to="/notifications" className={linkClass}>
          Notifications
        </NavLink>
        <NavLink to="/bookmarks" className={linkClass}>
          Saved
        </NavLink>
        <NavLink to="/search" className={linkClass}>
          Search
        </NavLink>
      </nav>
      <div className="mt-6 flex items-center justify-between px-2">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted">Messages</p>
        <button type="button" className="text-xs text-accent" aria-label="New direct message" onClick={() => setDialog("dm")}>
          New
        </button>
      </div>
      <div className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto">
        {conversations.isLoading ? (
          <p role="status" className="px-2 text-sm text-muted">
            Loading conversations…
          </p>
        ) : null}
        {conversations.isError ? (
          <p role="alert" className="px-2 text-sm text-danger">
            {errorText(conversations.error, "Conversations could not be loaded.")}{" "}
            <button type="button" className="underline" onClick={() => void conversations.refetch()}>
              Retry
            </button>
          </p>
        ) : null}
        {conversations.data?.conversations.length === 0 ? (
          <p className="px-2 text-sm text-muted">No direct messages yet.</p>
        ) : null}
        {conversations.data?.conversations.map((conversation) => {
          const others = conversation.members.filter((member) => member.id !== user?.id);
          const title = conversation.name || others.map((member) => member.displayName).join(", ") || "Conversation";
          const items: ContextMenuItem[] = [
            {
              id: "open",
              label: `Open ${title}`,
              onSelect: () => {
                setNavOpen(false);
              },
            },
            conversation.unreadCount > 0
              ? {
                  id: "read",
                  label: "Mark as read",
                  onSelect: () => {
                    void api.markRead(conversation.id).then(() => queryClient.invalidateQueries({ queryKey: ["conversations"] }));
                  },
                }
              : {
                  id: "unread",
                  label: "Mark unread",
                  onSelect: () => {
                    void api.markUnread(conversation.id).then(() => queryClient.invalidateQueries({ queryKey: ["conversations"] }));
                  },
                },
          ];
          return (
            <NavLink
              key={conversation.id}
              to={`/dm/${conversation.id}`}
              className={linkClass}
              onClick={() => setNavOpen(false)}
              onContextMenu={(event) => {
                const point = contextMenuFromEvent(event);
                setMenu({ ...point, label: title, items });
              }}
              onKeyDown={(event) => {
                const point = contextMenuFromKeyboard(event);
                if (point) setMenu({ ...point, label: title, items });
              }}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="truncate">{title}</span>
                {conversation.unreadCount > 0 ? (
                  <span className="rounded-full bg-accent px-1.5 text-[10px] font-semibold text-accent-foreground">
                    {conversation.unreadCount}
                  </span>
                ) : null}
              </span>
            </NavLink>
          );
        })}
      </div>
      <div className="mt-3">
        <Button type="button" variant="secondary" size="sm" onClick={() => setDialog("group")}>
          New group
        </Button>
      </div>
      <UserControls />
      {dialog === "dm" ? <DmDialog onClose={() => setDialog(null)} /> : null}
      {menu ? <ContextMenu x={menu.x} y={menu.y} label={menu.label} items={menu.items} onClose={() => setMenu(null)} /> : null}
      {dialog === "group" ? <GroupDialog onClose={() => setDialog(null)} /> : null}
    </div>
  );
}

function CommunitySidebar({ communityId, channelId }: { communityId: string; channelId?: string }) {
  const setNavOpen = useSession((state) => state.setNavOpen);
  const navigate = useNavigate();
  const detail = useQuery({ queryKey: ["community", communityId], queryFn: () => api.community(communityId) });
  const voice = useQuery({
    queryKey: ["voice", "community", communityId],
    queryFn: () => api.communityVoice(communityId),
    refetchInterval: 15_000,
  });
  const voiceCounts = new Map(voice.data?.channels.map((channel) => [channel.channelId, channel.participants.length]) ?? []);
  const [creating, setCreating] = useState<"channel" | "category" | null>(null);
  const permissions = new Set(detail.data?.permissions ?? []);

  return (
    <div className="flex h-full flex-col px-3 py-4">
      <CommunitiesButton />
      <div className="px-2">
        <p className="truncate text-base font-semibold">{detail.data?.community.name ?? "Community"}</p>
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          <button type="button" className="inline-flex min-h-11 items-center text-accent" onClick={() => { setNavOpen(false); navigate(`/c/${communityId}/settings`); }}>
            Settings
          </button>
          <button type="button" className="inline-flex min-h-11 items-center text-accent" onClick={() => { setNavOpen(false); navigate("/notifications"); }}>
            Notifications
          </button>
          <button type="button" className="inline-flex min-h-11 items-center text-accent" onClick={() => { setNavOpen(false); navigate(`/search?communityId=${communityId}&scope=community`); }}>
            Search
          </button>
          {permissions.has("ModerateMembers") ? (
            <button type="button" className="inline-flex min-h-11 items-center text-accent" onClick={() => { setNavOpen(false); navigate(`/c/${communityId}/moderation`); }}>
              Moderation
            </button>
          ) : null}
          {permissions.has("ViewAuditLog") ? (
            <button type="button" className="inline-flex min-h-11 items-center text-accent" onClick={() => { setNavOpen(false); navigate(`/c/${communityId}/audit`); }}>
              Audit log
            </button>
          ) : null}
          {permissions.has("ManageChannels") ? (
            <>
              <button type="button" className="text-accent" onClick={() => setCreating("channel")}>
                Channel
              </button>
              <button type="button" className="text-accent" onClick={() => setCreating("category")}>
                Category
              </button>
            </>
          ) : null}
        </div>
      </div>
      <nav className="mt-4 min-h-0 flex-1 overflow-y-auto" aria-label="Channels">
        {detail.isLoading ? (
          <p role="status" className="px-2 text-sm text-muted">
            Loading channels…
          </p>
        ) : null}
        {detail.isError ? (
          <p role="alert" className="px-2 text-sm text-danger">
            {errorText(detail.error, "Channels could not be loaded.")}{" "}
            <button type="button" className="underline" onClick={() => void detail.refetch()}>
              Retry
            </button>
          </p>
        ) : null}
        {detail.data && detail.data.channels.length === 0 ? (
          <p className="px-2 text-sm text-muted">No channels you can view.</p>
        ) : null}
        {detail.data ? (
          <ChannelGroups
            categories={detail.data.categories}
            channels={detail.data.channels}
            communityId={communityId}
            activeId={channelId}
            voiceCounts={voiceCounts}
            canManage={permissions.has("ManageChannels")}
            onNavigate={() => setNavOpen(false)}
          />
        ) : null}
      </nav>
      <UserControls />
      {creating === "channel" && detail.data ? (
        <ChannelDialog communityId={communityId} categories={detail.data.categories} onClose={() => setCreating(null)} />
      ) : null}
      {creating === "category" ? <CategoryDialog communityId={communityId} onClose={() => setCreating(null)} /> : null}
    </div>
  );
}

function ChannelGroups({
  categories,
  channels,
  communityId,
  activeId,
  voiceCounts,
  canManage,
  onNavigate,
}: {
  categories: Array<{ id: string; name: string }>;
  channels: ChannelSummary[];
  communityId: string;
  activeId?: string;
  voiceCounts: Map<string, number>;
  canManage: boolean;
  onNavigate: () => void;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState<string[]>(() =>
    readCollapsedCategories(typeof localStorage === "undefined" ? undefined : localStorage, communityId),
  );
  const [menu, setMenu] = useState<{ x: number; y: number; items: ContextMenuItem[]; label: string } | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);

  useEffect(() => {
    setCollapsed(readCollapsedCategories(typeof localStorage === "undefined" ? undefined : localStorage, communityId));
  }, [communityId]);

  function toggleCategory(id: string) {
    setCollapsed((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
      writeCollapsedCategories(typeof localStorage === "undefined" ? undefined : localStorage, communityId, next);
      return next;
    });
  }

  async function moveChannel(channelId: string, categoryId: string | null) {
    setMoveError(null);
    try {
      await api.updateChannel(communityId, channelId, { categoryId });
      await queryClient.invalidateQueries({ queryKey: ["community", communityId] });
    } catch (caught) {
      setMoveError(errorText(caught, "The channel was not moved."));
    }
  }

  const uncategorized = channels.filter((channel) => !channel.categoryId);
  const groups = [
    ...categories.map((category) => ({
      id: category.id,
      name: category.name,
      channels: channels.filter((channel) => channel.categoryId === category.id),
    })),
    ...(uncategorized.length > 0 ? [{ id: "none", name: "Channels", channels: uncategorized }] : []),
  ];
  return (
    <div className="space-y-4">
      {moveError ? (
        <p role="alert" className="px-2 text-xs text-danger">
          {moveError}
        </p>
      ) : null}
      {groups.map((group) => {
        const closed = collapsed.includes(group.id);
        return (
          <div
            key={group.id}
            onDragOver={(event) => {
              if (canManage) event.preventDefault();
            }}
            onDrop={(event) => {
              if (!canManage) return;
              event.preventDefault();
              const channelId = event.dataTransfer.getData("text/7chat-channel");
              if (channelId) void moveChannel(channelId, group.id === "none" ? null : group.id);
            }}
          >
            <button
              type="button"
              className="flex min-h-11 w-full items-center px-2 text-left text-[11px] font-medium uppercase tracking-[0.16em] text-muted"
              aria-expanded={!closed}
              onClick={() => toggleCategory(group.id)}
            >
              {group.name}
            </button>
            {closed ? null : (
              <div className="mt-1 space-y-1">
                {group.channels.map((channel) => {
                  const items: ContextMenuItem[] = [
                    {
                      id: "open",
                      label: `Open ${channel.name}`,
                      onSelect: () => {
                        onNavigate();
                        navigate(`/c/${communityId}/channels/${channel.id}`);
                      },
                    },
                    {
                      id: "search",
                      label: "Search this community",
                      onSelect: () => {
                        onNavigate();
                        navigate(`/search?communityId=${communityId}&scope=community`);
                      },
                    },
                    channel.unreadCount > 0
                      ? {
                          id: "read",
                          label: "Mark as read",
                          onSelect: () => {
                            void api.markRead(channel.conversationId).then(() => {
                              void queryClient.invalidateQueries({ queryKey: ["community", communityId] });
                            });
                          },
                        }
                      : {
                          id: "unread",
                          label: "Mark unread",
                          onSelect: () => {
                            void api.markUnread(channel.conversationId).then(() => {
                              void queryClient.invalidateQueries({ queryKey: ["community", communityId] });
                            });
                          },
                        },
                    ...(canManage
                      ? [
                          ...categories.map((category) => ({
                            id: `move-${category.id}`,
                            label: `Move to ${category.name}`,
                            disabled: channel.categoryId === category.id,
                            onSelect: () => void moveChannel(channel.id, category.id),
                          })),
                          {
                            id: "move-none",
                            label: "Move out of category",
                            disabled: !channel.categoryId,
                            onSelect: () => void moveChannel(channel.id, null),
                          },
                        ]
                      : []),
                  ];
                  return (
                    <NavLink
                      key={channel.id}
                      to={`/c/${communityId}/channels/${channel.id}`}
                      draggable={canManage}
                      onClick={onNavigate}
                      onDragStart={(event) => {
                        if (!canManage) return;
                        event.dataTransfer.setData("text/7chat-channel", channel.id);
                        event.dataTransfer.effectAllowed = "move";
                      }}
                      onContextMenu={(event) => {
                        const point = contextMenuFromEvent(event);
                        setMenu({ ...point, label: channel.name, items });
                      }}
                      onKeyDown={(event) => {
                        const point = contextMenuFromKeyboard(event);
                        if (point) setMenu({ ...point, label: channel.name, items });
                      }}
                      className={linkClass}
                      aria-current={channel.id === activeId ? "page" : undefined}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {channel.type === "forum" ? "Forum · " : ""}
                          {channel.type === "voice" ? "Voice · " : ""}
                          {channel.restricted ? "Private · " : ""}
                          {channel.name}
                        </span>
                        {channel.type === "voice" && (voiceCounts.get(channel.id) ?? 0) > 0 ? (
                          <span className="shrink-0 text-xs text-muted">{voiceCounts.get(channel.id)} in voice</span>
                        ) : null}
                        {channel.unreadCount > 0 ? (
                          <span className="rounded-full bg-accent px-1.5 text-xs font-semibold text-accent-foreground">
                            {channel.unreadCount}
                          </span>
                        ) : null}
                      </span>
                    </NavLink>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
      {menu ? <ContextMenu x={menu.x} y={menu.y} label={menu.label} items={menu.items} onClose={() => setMenu(null)} /> : null}
    </div>
  );
}

function DmDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setNavOpen = useSession((state) => state.setNavOpen);
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const conversation = await api.openConversation({ kind: "dm", username });
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      setNavOpen(false);
      navigate(`/dm/${conversation.id}`);
      onClose();
    } catch (caught) {
      setError(errorText(caught, "Could not open that conversation."));
      setPending(false);
    }
  }

  return (
    <Dialog title="New message" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)}>
        <Field label="Username">
          <Input value={username} onChange={(event) => setUsername(event.target.value)} required />
        </Field>
        <FormError message={error} />
        <Button className="mt-4" type="submit" disabled={pending}>
          {pending ? "Opening…" : "Open conversation"}
        </Button>
      </form>
    </Dialog>
  );
}

function GroupDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setNavOpen = useSession((state) => state.setNavOpen);
  const [usernames, setUsernames] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const conversation = await api.openConversation({
        kind: "group",
        usernames: usernames.split(/[\s,]+/).filter(Boolean),
        name: name.trim() || undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      setNavOpen(false);
      navigate(`/dm/${conversation.id}`);
      onClose();
    } catch (caught) {
      setError(errorText(caught, "The group was not created."));
      setPending(false);
    }
  }

  return (
    <Dialog title="New group" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)}>
        <Field label="Usernames">
          <Input value={usernames} onChange={(event) => setUsernames(event.target.value)} placeholder="ada grace" required />
        </Field>
        <p className="mt-2 text-xs text-muted">At least two other people, separated by spaces.</p>
        <Field label="Name">
          <Input value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <FormError message={error} />
        <Button className="mt-4" type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create group"}
        </Button>
      </form>
    </Dialog>
  );
}

function ChannelDialog({
  communityId,
  categories,
  onClose,
}: {
  communityId: string;
  categories: Array<{ id: string; name: string }>;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setNavOpen = useSession((state) => state.setNavOpen);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [isPrivate, setPrivate] = useState(false);
  const [channelType, setChannelType] = useState<"text" | "forum" | "voice">("text");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const channel = await api.createChannel(communityId, {
        name,
        categoryId: categoryId || null,
        private: isPrivate,
        type: channelType,
      });
      await queryClient.invalidateQueries({ queryKey: ["community", communityId] });
      setNavOpen(false);
      navigate(`/c/${communityId}/channels/${channel.id}`);
      onClose();
    } catch (caught) {
      setError(errorText(caught, "The channel was not created."));
      setPending(false);
    }
  }

  return (
    <Dialog title="New channel" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)}>
        <Field label="Name">
          <Input value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} />
        </Field>
        <Field label="Type">
          <select
            value={channelType}
            onChange={(event) => {
              const value = event.target.value;
              setChannelType(value === "forum" || value === "voice" ? value : "text");
            }}
            className="h-10 w-full rounded-md border bg-surface px-3 text-sm"
          >
            <option value="text">Text</option>
            <option value="forum">Forum</option>
            <option value="voice">Voice</option>
          </select>
        </Field>
        <Field label="Category">
          <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className="h-10 w-full rounded-md border bg-surface px-3 text-sm">
            <option value="">No category</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </Field>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={isPrivate} onChange={(event) => setPrivate(event.target.checked)} />
          Private — members cannot read or send unless a role override allows it
        </label>
        <FormError message={error} />
        <Button className="mt-4" type="submit" disabled={pending || name.trim().length === 0}>
          {pending ? "Creating…" : "Create channel"}
        </Button>
      </form>
    </Dialog>
  );
}

function CategoryDialog({ communityId, onClose }: { communityId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await api.createCategory(communityId, name);
      await queryClient.invalidateQueries({ queryKey: ["community", communityId] });
      onClose();
    } catch (caught) {
      setError(errorText(caught, "The category was not created."));
      setPending(false);
    }
  }

  return (
    <Dialog title="New category" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)}>
        <Field label="Name">
          <Input value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} />
        </Field>
        <FormError message={error} />
        <Button className="mt-4" type="submit" disabled={pending || name.trim().length === 0}>
          {pending ? "Creating…" : "Create category"}
        </Button>
      </form>
    </Dialog>
  );
}
