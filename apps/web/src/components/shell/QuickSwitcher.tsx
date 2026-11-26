import type { ChannelSummary, CommunitySummary, ConversationSummary } from "@7chat/types";
import { useQuery, useQueries } from "@tanstack/react-query";
import { useEffect, useId, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import {
  buildPlaces,
  filterPlaces,
  isQuickSwitcherChord,
  shortcutLabel,
  type SwitchPlace,
} from "@/lib/switcher";
import { useSession } from "@/stores/session";

export function QuickSwitcher() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!isQuickSwitcherChord(event)) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen((value) => !value);
    }
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  if (!open) return null;
  return <QuickSwitcherDialog onClose={() => setOpen(false)} />;
}

function QuickSwitcherDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const setNavOpen = useSession((state) => state.setNavOpen);
  const setMembersOpen = useSession((state) => state.setMembersOpen);
  const selfId = useSession((state) => state.user?.id);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const label = shortcutLabel(typeof navigator === "undefined" ? "" : navigator.platform);

  const communities = useQuery({ queryKey: ["communities"], queryFn: () => api.communities() });
  const conversations = useQuery({ queryKey: ["conversations"], queryFn: () => api.conversations() });
  const communityList = communities.data?.communities;
  const detailQueries = useQueries({
    queries: (communityList ?? []).map((community) => ({
      queryKey: ["community", community.id] as const,
      queryFn: () => api.community(community.id),
    })),
  });

  const places = useMemo(() => {
    const communityChannels = detailQueries.flatMap((detail) =>
      detail.data
        ? [
            {
              communityId: detail.data.community.id,
              channels: detail.data.channels.map(channelInput),
            },
          ]
        : [],
    );
    return buildPlaces({
      communities: (communityList ?? []).map(communityInput),
      communityChannels,
      conversations: (conversations.data?.conversations ?? []).map(conversationInput),
      selfId,
    });
  }, [communityList, conversations.data, detailQueries, selfId]);

  const filtered = useMemo(() => filterPlaces(places, query), [places, query]);
  const results = filtered.places;
  const current = results.length === 0 ? -1 : Math.min(active, results.length - 1);
  const loading = communities.isLoading || conversations.isLoading;
  const channelsLoading = detailQueries.some((detail) => detail.isPending);
  const failed = communities.isError || conversations.isError || detailQueries.some((detail) => detail.isError);
  const failure = communities.error ?? conversations.error ?? detailQueries.find((detail) => detail.error)?.error;

  useEffect(() => {
    setActive(0);
  }, [query]);

  const activeId = current >= 0 ? results[current]?.id : null;
  useEffect(() => {
    if (current < 0) return;
    document.getElementById(`${listId}-option-${current}`)?.scrollIntoView({ block: "nearest" });
  }, [activeId, current, listId]);

  function retry() {
    void communities.refetch();
    void conversations.refetch();
    for (const detail of detailQueries) void detail.refetch();
  }

  function choose(place: SwitchPlace) {
    setNavOpen(false);
    setMembersOpen(false);
    navigate(place.href);
    onClose();
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (results.length === 0) return;
      setActive((index) => (Math.min(index, results.length - 1) + 1) % results.length);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length === 0) return;
      setActive((index) => (Math.min(index, results.length - 1) - 1 + results.length) % results.length);
      return;
    }
    if (event.key === "Enter" && event.target instanceof HTMLInputElement && !event.nativeEvent.isComposing) {
      event.preventDefault();
      const place = current >= 0 ? results[current] : undefined;
      if (place) choose(place);
    }
  }

  return (
    <Dialog title="Jump to" onClose={onClose}>
      <div onKeyDown={onKeyDown}>
        <p className="text-xs text-muted">Communities, channels, and conversations you can already open.</p>
        <Input
          className="mt-3"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={current >= 0 ? `${listId}-option-${current}` : undefined}
          aria-label="Jump to a community, channel, or conversation"
          placeholder="Name or #channel"
          value={query}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="mt-3 max-h-[min(24rem,calc(100dvh-14rem))] overflow-y-auto">
          {loading ? (
            <p role="status" className="px-2 py-3 text-sm text-muted">
              Loading places…
            </p>
          ) : null}
          {!loading && places.length === 0 && !failed ? (
            <p className="px-2 py-3 text-sm text-muted">No communities or conversations yet.</p>
          ) : null}
          {!loading && places.length > 0 && results.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted">Nothing matches.</p>
          ) : null}
          {results.length > 0 ? (
            <ul id={listId} role="listbox" aria-label="Places" className="space-y-1">
              {results.map((place, index) => {
                const selected = index === current;
                return (
                  <li key={place.id} role="presentation">
                    <button
                      id={`${listId}-option-${index}`}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-2 text-left ${
                        selected ? "bg-surface-2 text-foreground" : "text-foreground hover:bg-surface"
                      }`}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => choose(place)}
                    >
                      <span className="w-16 shrink-0 text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
                        {place.badge}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{place.title}</span>
                        <span className="block truncate text-xs text-muted">{place.hint}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
        {channelsLoading && !loading ? <p className="mt-2 text-xs text-muted">Loading channels…</p> : null}
        {filtered.truncated ? <p className="mt-2 text-xs text-muted">Showing the first {results.length}. Type to narrow.</p> : null}
        {failed ? (
          <p role="alert" className="mt-2 text-sm text-danger">
            {errorText(failure, "Some places could not be loaded.")}{" "}
            <button type="button" className="underline" onClick={retry}>
              Retry
            </button>
          </p>
        ) : null}
        <p className="mt-3 text-xs text-muted">{label} closes this. Escape does too.</p>
      </div>
    </Dialog>
  );
}

function communityInput(community: CommunitySummary) {
  return { id: community.id, name: community.name, visibility: community.visibility };
}

function channelInput(channel: ChannelSummary) {
  return {
    id: channel.id,
    name: channel.name,
    topic: channel.topic,
    type: channel.type,
    restricted: channel.restricted,
    position: channel.position,
  };
}

function conversationInput(conversation: ConversationSummary) {
  return {
    id: conversation.id,
    kind: conversation.kind,
    name: conversation.name,
    members: conversation.members.map((member) => ({
      id: member.id,
      username: member.username,
      displayName: member.displayName,
    })),
  };
}
