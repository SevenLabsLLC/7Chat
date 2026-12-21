import type { PublicProfile } from "@7chat/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ForumPane } from "@/components/forums/ForumPane";
import { MessagePane } from "@/components/messages/MessagePane";
import { VoiceStage } from "@/components/voice/VoiceStage";
import { BookmarksPanel } from "@/components/panels/BookmarksPanel";
import { DiscoverPanel } from "@/components/panels/DiscoverPanel";
import { FriendsPanel } from "@/components/panels/FriendsPanel";
import { NotificationsPanel } from "@/components/panels/NotificationsPanel";
import { ProfilePanel } from "@/components/panels/ProfilePanel";
import { PublicProfilePanel } from "@/components/panels/PublicProfilePanel";
import { SearchPanel } from "@/components/panels/SearchPanel";
import { SettingsPanel } from "@/components/panels/SettingsPanel";
import { UserSettingsPanel } from "@/components/panels/UserSettingsPanel";
import { DevelopersPanel } from "@/components/developers/DeveloperPanels";
import { AuditPanel, ModerationPanel } from "@/components/moderation/ModerationPanels";
import { StatusDot, statusLabel } from "@/components/people/StatusDot";
import { CommunityRail } from "@/components/shell/CommunityRail";
import { MemberList } from "@/components/shell/MemberList";
import { Sidebar } from "@/components/shell/Sidebar";
import { AppShell } from "@/components/shell/AppShell";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { RealtimeProvider } from "@/lib/realtime";
import { ActiveCallBar, VoiceProvider } from "@/lib/voice";
import { useLivePresence } from "@/stores/presence";
import { useSession } from "@/stores/session";

export function Workspace() {
  return (
    <RealtimeProvider>
      <VoiceProvider>
        <WorkspaceBody />
      </VoiceProvider>
    </RealtimeProvider>
  );
}

function WorkspaceBody() {
  const params = useParams();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useSession((state) => state.user);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const communityId = params.communityId;
  const channelId = params.channelId;
  const conversationId = params.conversationId;
  const inviteCode = params.code;
  const profileUsername = params.username;
  const jumpMessageId = searchParams.get("message");

  const detail = useQuery({
    queryKey: ["community", communityId],
    queryFn: () => api.community(communityId ?? ""),
    enabled: Boolean(communityId),
  });
  const conversation = useQuery({
    queryKey: ["conversation", conversationId],
    queryFn: () => api.conversation(conversationId ?? ""),
    enabled: Boolean(conversationId),
  });

  useEffect(() => {
    if (!inviteCode) return;
    let cancelled = false;
    setInviteError(null);
    void api
      .joinInvite(inviteCode)
      .then((joined) => {
        if (cancelled) return;
        void queryClient.invalidateQueries({ queryKey: ["communities"] });
        navigate(`/c/${joined.community.id}`, { replace: true });
      })
      .catch((error: unknown) => {
        if (!cancelled) setInviteError(errorText(error, "That invite could not be used."));
      });
    return () => {
      cancelled = true;
    };
  }, [inviteCode, navigate, queryClient]);

  const channel = detail.data?.channels.find((item) => item.id === channelId);
  const dmTitle = conversation.data
    ? conversation.data.name ||
      conversation.data.members
        .filter((member) => member.id !== user?.id)
        .map((member) => member.displayName)
        .join(", ") ||
      "Conversation"
    : "Conversation";

  const path = location.pathname;
  let main = <FriendsPanel />;
  if (inviteCode) {
    main = (
      <div className="px-4 py-6">
        {inviteError ? <p className="text-sm text-danger">{inviteError}</p> : <p className="text-sm text-muted">Joining with that invite…</p>}
      </div>
    );
  } else if (path === "/discover") {
    main = <DiscoverPanel />;
  } else if (path === "/search") {
    main = <SearchPanel />;
  } else if (path === "/notifications") {
    main = <NotificationsPanel />;
  } else if (path === "/bookmarks") {
    main = <BookmarksPanel />;
  } else if (path === "/profile") {
    main = <ProfilePanel />;
  } else if (profileUsername && path === `/u/${profileUsername}`) {
    main = <PublicProfilePanel />;
  } else if (path === "/settings") {
    main = <UserSettingsPanel />;
  } else if (path === "/developers") {
    main = <DevelopersPanel />;
  } else if (communityId && path === `/c/${communityId}/settings`) {
    main = <SettingsPanel communityId={communityId} />;
  } else if (communityId && path === `/c/${communityId}/moderation`) {
    main = <ModerationPanel communityId={communityId} />;
  } else if (communityId && path === `/c/${communityId}/audit`) {
    main = <AuditPanel communityId={communityId} />;
  } else if (conversationId) {
    main = conversation.isError ? (
      <p className="px-4 py-6 text-sm text-danger">{errorText(conversation.error, "This conversation is not available.")}</p>
    ) : (
      <MessagePane
        key={conversationId}
        conversationId={conversationId}
        title={dmTitle}
        subtitle={conversation.data?.kind === "group" ? "Group conversation" : "Direct message"}
        call={
          conversation.data?.kind === "dm" || conversation.data?.kind === "group"
            ? { kind: conversation.data.kind, title: dmTitle }
            : undefined
        }
        initialMessageId={jumpMessageId}
      />
    );
  } else if (communityId && channel?.type === "voice") {
    main = (
      <VoiceStage
        channelId={channel.id}
        title={channel.name}
        subtitle={channel.topic || detail.data?.community.name}
      />
    );
  } else if (communityId && channel?.type === "forum") {
    main = (
      <ForumPane
        channelId={channel.id}
        conversationId={channel.conversationId}
        title={channel.name}
        subtitle={channel.topic || detail.data?.community.name}
      />
    );
  } else if (communityId && channel) {
    const thread = searchParams.get("thread");
    main = (
      <MessagePane
        key={`${channel.conversationId}:${thread ?? ""}`}
        conversationId={channel.conversationId}
        title={channel.name}
        subtitle={channel.topic || (channel.restricted ? "Private channel" : detail.data?.community.name)}
        initialThreadId={thread}
        initialMessageId={jumpMessageId}
        commandsCommunityId={communityId}
      />
    );
  } else if (communityId && channelId && detail.data && !channel) {
    main = <p className="px-4 py-6 text-sm text-muted">That channel is not in your view. It may be private, or it may not exist.</p>;
  } else if (communityId && detail.isError) {
    main = <p className="px-4 py-6 text-sm text-danger">{errorText(detail.error, "This community is not available.")}</p>;
  } else if (communityId) {
    main = (
      <div className="px-4 py-6">
        <h1 className="text-xl font-semibold">{detail.data?.community.name ?? "Community"}</h1>
        <p className="mt-2 text-sm text-muted">{detail.data?.community.description || "Choose a channel."}</p>
        {detail.isLoading ? <p role="status" className="mt-4 text-sm text-muted">Loading community…</p> : null}
      </div>
    );
  }

  const members = communityId && !inviteCode ? <MemberList communityId={communityId} /> : conversation.data ? <DmPeople people={conversation.data.members} selfId={user?.id} /> : null;

  return (
    <AppShell rail={<CommunityRail />} sidebar={<Sidebar />} members={members}>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ActiveCallBar />
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{main}</div>
      </div>
    </AppShell>
  );
}

function DmPeople({ people, selfId }: { people: PublicProfile[]; selfId?: string }) {
  const live = useLivePresence((state) => state.byUser);
  const navigate = useNavigate();
  return (
    <aside aria-label="People" className="px-3 py-4">
      <p className="px-2 text-xs font-medium uppercase tracking-[0.16em] text-muted">People</p>
      <ul className="mt-3 space-y-2">
        {people.map((person) => {
          const status = live[person.id] ?? person.status;
          return (
            <li key={person.id} className="px-2 py-1">
              <button type="button" className="text-left text-sm font-medium" style={{ color: person.accentColor }} onClick={() => navigate(`/u/${person.username}`)}>
                {person.displayName}
                {person.id === selfId ? <span className="ml-1 text-xs text-muted">you</span> : null}
              </button>
              <p className="flex items-center gap-1 text-xs text-muted">
                <StatusDot status={status} />
                {person.customStatus || statusLabel(status)}
              </p>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
