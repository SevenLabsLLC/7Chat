import type {
  AdminCommunityRow,
  AdminUserRow,
  AppealView,
  BotDetail,
  BotInstallView,
  BotSummary,
  CommandInteractionView,
  CreatedBotToken,
  CreatedIncomingWebhook,
  IncomingWebhookView,
  SlashCommandView,
  ApiErrorBody,
  AuditEventView,
  AuthSession,
  BanView,
  CommunityDetail,
  CommunitySummary,
  CommunityVoiceRoster,
  ConversationDetail,
  ConversationSummary,
  FriendList,
  InviteSummary,
  KeywordView,
  MemberSummary,
  AttachmentView,
  BookmarkListItem,
  ForumPostDetail,
  ForumPostView,
  MessagePage,
  MessageView,
  NotificationPreferenceView,
  NotificationView,
  PollView,
  PublicProfile,
  PublicUser,
  ReactionSummary,
  ReportView,
  RoleSummary,
  SearchHit,
  VoiceRoster,
  VoiceTokenResponse,
  WarningView,
} from "@7chat/types";
import type {
  AssignRolesInput,
  AppealBodyInput,
  BanMemberInput,
  CreateBotInput,
  CreateBotTokenInput,
  CreateChannelInput,
  CreateCommandInput,
  CreateCommunityInput,
  CreateWebhookInput,
  CreateConversationInput,
  CreateForumPostInput,
  CreateForumReplyInput,
  CreateInviteInput,
  InstallBotInput,
  InvokeCommandInput,
  CreateMessageInput,
  CreatePollInput,
  CreateReportInput,
  EmailVerificationConfirmInput,
  KeywordInput,
  KickMemberInput,
  LoginInput,
  NotificationPreferenceInput,
  PasswordResetConfirmInput,
  PasswordResetRequestInput,
  RegisterInput,
  ReplaceOverridesInput,
  RoleBodyInput,
  SlowModeInput,
  TimeoutMemberInput,
  UnbanMemberInput,
  RespondInteractionInput,
  UpdateBotInput,
  UpdateChannelInput,
  UpdateCommunityInput,
  UpdateProfileInput,
  UpdateRoleInput,
  VoiceStateInput,
  WarnMemberInput,
  WebhookMessageInput,
} from "@7chat/validation";

export interface SevenChatClientOptions {
  /** Origin of the API, without a trailing path. Empty uses same-origin relative URLs. */
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  /** Native clients pass a bearer token. Web leaves this unset and relies on the session cookie. */
  getSessionToken?: () => string | null | undefined;
  /** Bot clients send `Authorization: Bot`. When this returns a token it is used instead of the session bearer. */
  getBotToken?: () => string | null | undefined;
}

export class ApiError extends Error {
  readonly status: number;
  readonly issues?: ApiErrorBody["issues"];

  constructor(status: number, message: string, issues?: ApiErrorBody["issues"]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.issues = issues;
  }
}

export class SevenChatClient {
  constructor(private readonly options: SevenChatClientOptions = {}) {}

  register(input: RegisterInput): Promise<AuthSession> {
    return this.request<AuthSession>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  login(input: LoginInput): Promise<AuthSession> {
    return this.request<AuthSession>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  oidcStatus(): Promise<{ enabled: boolean }> {
    return this.request<{ enabled: boolean }>("/api/v1/auth/oidc");
  }

  logout(): Promise<{ ok: true }> {
    return this.request<{ ok: true }>("/api/v1/auth/logout", { method: "POST" });
  }

  me(): Promise<{ user: PublicUser }> {
    return this.request<{ user: PublicUser }>("/api/v1/auth/me");
  }

  requestEmailVerification(): Promise<{ ok: true; alreadyVerified: boolean }> {
    return this.request("/api/v1/auth/email-verification/request", { method: "POST" });
  }

  confirmEmailVerification(input: EmailVerificationConfirmInput): Promise<{ ok: true }> {
    return this.request("/api/v1/auth/email-verification/confirm", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  requestPasswordReset(input: PasswordResetRequestInput): Promise<{ ok: true }> {
    return this.request("/api/v1/auth/password-reset/request", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  confirmPasswordReset(input: PasswordResetConfirmInput): Promise<{ ok: true }> {
    return this.request("/api/v1/auth/password-reset/confirm", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  adminUsers(): Promise<{ users: AdminUserRow[] }> {
    return this.request("/api/v1/admin/users");
  }

  adminCommunities(): Promise<{ communities: AdminCommunityRow[] }> {
    return this.request("/api/v1/admin/communities");
  }

  revokeUserSessions(userId: string): Promise<{ ok: true; revoked: number }> {
    return this.request(`/api/v1/admin/users/${userId}/revoke-sessions`, { method: "POST" });
  }

  adminReports(): Promise<{ reports: ReportView[] }> {
    return this.request("/api/v1/admin/reports");
  }

  reviewReport(reportId: string): Promise<ReportView> {
    return this.request(`/api/v1/admin/reports/${reportId}/review`, { method: "POST" });
  }

  adminAudit(): Promise<{ events: AuditEventView[] }> {
    return this.request("/api/v1/admin/audit");
  }

  myWarnings(): Promise<{ warnings: WarningView[] }> {
    return this.request("/api/v1/moderation/warnings");
  }

  myBans(): Promise<{ bans: BanView[] }> {
    return this.request("/api/v1/moderation/bans");
  }

  warnMember(communityId: string, input: WarnMemberInput): Promise<WarningView> {
    return this.request(`/api/v1/communities/${communityId}/warnings`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  timeoutMember(communityId: string, input: TimeoutMemberInput): Promise<{ until: string }> {
    return this.request(`/api/v1/communities/${communityId}/timeouts`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  kickMember(communityId: string, input: KickMemberInput): Promise<{ ok: true }> {
    return this.request(`/api/v1/communities/${communityId}/kicks`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  banMember(communityId: string, input: BanMemberInput): Promise<{ id: string }> {
    return this.request(`/api/v1/communities/${communityId}/bans`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  unbanMember(communityId: string, input: UnbanMemberInput): Promise<{ ok: true }> {
    return this.request(`/api/v1/communities/${communityId}/unbans`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  submitAppeal(communityId: string, input: AppealBodyInput): Promise<AppealView> {
    return this.request(`/api/v1/communities/${communityId}/appeals`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  appeals(communityId: string): Promise<{ appeals: AppealView[] }> {
    return this.request(`/api/v1/communities/${communityId}/appeals`);
  }

  acceptAppeal(communityId: string, appealId: string): Promise<AppealView> {
    return this.request(`/api/v1/communities/${communityId}/appeals/${appealId}/accept`, { method: "POST" });
  }

  denyAppeal(communityId: string, appealId: string): Promise<AppealView> {
    return this.request(`/api/v1/communities/${communityId}/appeals/${appealId}/deny`, { method: "POST" });
  }

  setSlowMode(communityId: string, channelId: string, input: SlowModeInput): Promise<{ seconds: number }> {
    return this.request(`/api/v1/communities/${communityId}/channels/${channelId}/slow-mode`, {
      method: "PUT",
      body: JSON.stringify(input),
    });
  }

  keywords(communityId: string): Promise<{ keywords: KeywordView[] }> {
    return this.request(`/api/v1/communities/${communityId}/keywords`);
  }

  addKeyword(communityId: string, input: KeywordInput): Promise<KeywordView> {
    return this.request(`/api/v1/communities/${communityId}/keywords`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  removeKeyword(communityId: string, keywordId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/communities/${communityId}/keywords/${keywordId}`, { method: "DELETE" });
  }

  communityAudit(communityId: string): Promise<{ events: AuditEventView[] }> {
    return this.request(`/api/v1/communities/${communityId}/audit`);
  }

  createReport(input: CreateReportInput): Promise<ReportView> {
    return this.request("/api/v1/reports", { method: "POST", body: JSON.stringify(input) });
  }

  updateProfile(input: UpdateProfileInput): Promise<PublicUser> {
    return this.request<PublicUser>("/api/v1/users/me", {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  }

  uploadAvatar(file: UploadFile): Promise<PublicUser> {
    return this.sendFile("/api/v1/users/me/avatar", file);
  }

  deleteAvatar(): Promise<PublicUser> {
    return this.request("/api/v1/users/me/avatar", { method: "DELETE" });
  }

  uploadBanner(file: UploadFile): Promise<PublicUser> {
    return this.sendFile("/api/v1/users/me/banner", file);
  }

  deleteBanner(): Promise<PublicUser> {
    return this.request("/api/v1/users/me/banner", { method: "DELETE" });
  }

  profile(username: string): Promise<PublicProfile> {
    return this.request<PublicProfile>(`/api/v1/users/${encodeURIComponent(username)}`);
  }

  friends(): Promise<FriendList> {
    return this.request<FriendList>("/api/v1/friends");
  }

  requestFriend(username: string): Promise<{ status: "pending" | "accepted"; requestId: string }> {
    return this.request("/api/v1/friends/requests", {
      method: "POST",
      body: JSON.stringify({ username }),
    });
  }

  acceptFriend(requestId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/friends/requests/${requestId}/accept`, { method: "POST" });
  }

  declineFriend(requestId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/friends/requests/${requestId}/decline`, { method: "POST" });
  }

  cancelFriend(requestId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/friends/requests/${requestId}`, { method: "DELETE" });
  }

  removeFriend(userId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/friends/${userId}`, { method: "DELETE" });
  }

  blockUser(username: string): Promise<{ ok: true }> {
    return this.request("/api/v1/friends/blocks", {
      method: "POST",
      body: JSON.stringify({ username }),
    });
  }

  unblockUser(userId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/friends/blocks/${userId}`, { method: "DELETE" });
  }

  mutualFriends(username: string): Promise<{ users: PublicProfile[] }> {
    return this.request(`/api/v1/friends/mutual/${encodeURIComponent(username)}`);
  }

  communities(): Promise<{ communities: CommunitySummary[] }> {
    return this.request("/api/v1/communities");
  }

  discoverCommunities(): Promise<{ communities: CommunitySummary[] }> {
    return this.request("/api/v1/communities/discover");
  }

  createCommunity(input: CreateCommunityInput): Promise<CommunityDetail> {
    return this.request("/api/v1/communities", { method: "POST", body: JSON.stringify(input) });
  }

  community(id: string): Promise<CommunityDetail> {
    return this.request(`/api/v1/communities/${id}`);
  }

  updateCommunity(id: string, input: UpdateCommunityInput): Promise<CommunityDetail> {
    return this.request(`/api/v1/communities/${id}`, { method: "PATCH", body: JSON.stringify(input) });
  }

  uploadCommunityIcon(id: string, file: UploadFile): Promise<CommunityDetail> {
    return this.sendFile(`/api/v1/communities/${id}/icon`, file);
  }

  deleteCommunityIcon(id: string): Promise<CommunityDetail> {
    return this.request(`/api/v1/communities/${id}/icon`, { method: "DELETE" });
  }

  uploadCommunityBanner(id: string, file: UploadFile): Promise<CommunityDetail> {
    return this.sendFile(`/api/v1/communities/${id}/banner`, file);
  }

  deleteCommunityBanner(id: string): Promise<CommunityDetail> {
    return this.request(`/api/v1/communities/${id}/banner`, { method: "DELETE" });
  }

  deleteCommunity(id: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/communities/${id}`, { method: "DELETE" });
  }

  joinCommunity(id: string): Promise<CommunityDetail> {
    return this.request(`/api/v1/communities/${id}/join`, { method: "POST" });
  }

  leaveCommunity(id: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/communities/${id}/leave`, { method: "POST" });
  }

  joinInvite(code: string): Promise<CommunityDetail> {
    return this.request(`/api/v1/invites/${encodeURIComponent(code)}/join`, { method: "POST" });
  }

  members(communityId: string): Promise<{ members: MemberSummary[] }> {
    return this.request(`/api/v1/communities/${communityId}/members`);
  }

  assignRoles(communityId: string, userId: string, input: AssignRolesInput): Promise<{ ok: true }> {
    return this.request(`/api/v1/communities/${communityId}/members/${userId}/roles`, {
      method: "PUT",
      body: JSON.stringify(input),
    });
  }

  createCategory(communityId: string, name: string) {
    return this.request<{ id: string; name: string; position: number }>(
      `/api/v1/communities/${communityId}/categories`,
      { method: "POST", body: JSON.stringify({ name }) },
    );
  }

  createChannel(communityId: string, input: CreateChannelInput) {
    return this.request<{ id: string; conversationId: string; type: "text" | "forum" | "voice" }>(
      `/api/v1/communities/${communityId}/channels`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  }

  updateChannel(communityId: string, channelId: string, input: UpdateChannelInput): Promise<{ ok: true }> {
    return this.request(`/api/v1/communities/${communityId}/channels/${channelId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  }

  roles(communityId: string): Promise<{ roles: RoleSummary[] }> {
    return this.request(`/api/v1/communities/${communityId}/roles`);
  }

  createRole(communityId: string, input: RoleBodyInput): Promise<RoleSummary> {
    return this.request(`/api/v1/communities/${communityId}/roles`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  updateRole(communityId: string, roleId: string, input: UpdateRoleInput): Promise<RoleSummary> {
    return this.request(`/api/v1/communities/${communityId}/roles/${roleId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  }

  deleteRole(communityId: string, roleId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/communities/${communityId}/roles/${roleId}`, { method: "DELETE" });
  }

  invites(communityId: string): Promise<{ invites: InviteSummary[] }> {
    return this.request(`/api/v1/communities/${communityId}/invites`);
  }

  createInvite(communityId: string, input: CreateInviteInput = {}): Promise<InviteSummary> {
    return this.request(`/api/v1/communities/${communityId}/invites`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  revokeInvite(communityId: string, inviteId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/communities/${communityId}/invites/${inviteId}`, { method: "DELETE" });
  }

  replaceOverrides(communityId: string, channelId: string, input: ReplaceOverridesInput): Promise<{ ok: true }> {
    return this.request(`/api/v1/communities/${communityId}/channels/${channelId}/overrides`, {
      method: "PUT",
      body: JSON.stringify(input),
    });
  }

  conversations(): Promise<{ conversations: ConversationSummary[] }> {
    return this.request("/api/v1/conversations");
  }

  openConversation(input: CreateConversationInput): Promise<ConversationDetail> {
    return this.request("/api/v1/conversations", { method: "POST", body: JSON.stringify(input) });
  }

  conversation(id: string): Promise<ConversationDetail> {
    return this.request(`/api/v1/conversations/${id}`);
  }

  mentionCandidates(id: string): Promise<{ people: PublicProfile[] }> {
    return this.request(`/api/v1/conversations/${id}/mention-candidates`);
  }

  messages(id: string, query: { cursor?: string; around?: string; newer?: string; limit?: number } = {}): Promise<MessagePage> {
    const params = new URLSearchParams();
    if (query.cursor) params.set("cursor", query.cursor);
    if (query.around) params.set("around", query.around);
    if (query.newer) params.set("newer", query.newer);
    if (query.limit) params.set("limit", String(query.limit));
    const queryString = params.toString();
    const suffix = queryString ? `?${queryString}` : "";
    return this.request(`/api/v1/conversations/${id}/messages${suffix}`);
  }

  sendMessage(id: string, input: CreateMessageInput): Promise<MessageView> {
    return this.request(`/api/v1/conversations/${id}/messages`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  editMessage(id: string, messageId: string, content: string): Promise<MessageView> {
    return this.request(`/api/v1/conversations/${id}/messages/${messageId}`, {
      method: "PATCH",
      body: JSON.stringify({ content }),
    });
  }

  deleteMessage(id: string, messageId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/conversations/${id}/messages/${messageId}`, { method: "DELETE" });
  }

  markRead(id: string, messageId?: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/conversations/${id}/read`, {
      method: "POST",
      body: JSON.stringify(messageId ? { messageId } : {}),
    });
  }

  markUnread(id: string, messageId?: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/conversations/${id}/unread`, {
      method: "POST",
      body: JSON.stringify(messageId ? { messageId } : {}),
    });
  }

  pins(id: string): Promise<{ messages: MessageView[] }> {
    return this.request(`/api/v1/conversations/${id}/pins`);
  }

  pinMessage(id: string, messageId: string): Promise<MessageView> {
    return this.request(`/api/v1/conversations/${id}/messages/${messageId}/pin`, { method: "PUT" });
  }

  unpinMessage(id: string, messageId: string): Promise<MessageView> {
    return this.request(`/api/v1/conversations/${id}/messages/${messageId}/pin`, { method: "DELETE" });
  }

  setMuted(id: string, muted: boolean): Promise<{ muted: boolean }> {
    return this.request(`/api/v1/conversations/${id}/mute`, {
      method: "PUT",
      body: JSON.stringify({ muted }),
    });
  }

  uploadAttachment(conversationId: string, file: Blob, filename: string): Promise<AttachmentView> {
    const body = new FormData();
    body.append("file", file, filename);
    return this.request(`/api/v1/conversations/${conversationId}/attachments`, { method: "POST", body });
  }

  react(conversationId: string, messageId: string, emoji: string): Promise<{ reactions: ReactionSummary[] }> {
    return this.request(`/api/v1/conversations/${conversationId}/messages/${messageId}/reactions`, {
      method: "PUT",
      body: JSON.stringify({ emoji }),
    });
  }

  unreact(conversationId: string, messageId: string, emoji: string): Promise<{ reactions: ReactionSummary[] }> {
    return this.request(`/api/v1/conversations/${conversationId}/messages/${messageId}/reactions`, {
      method: "DELETE",
      body: JSON.stringify({ emoji }),
    });
  }

  createThread(conversationId: string, messageId: string, content: string): Promise<{ threadId: string; message: MessageView }> {
    return this.request(`/api/v1/conversations/${conversationId}/messages/${messageId}/threads`, {
      method: "POST",
      body: JSON.stringify({ content }),
    });
  }

  threads(conversationId: string): Promise<{
    threads: Array<{
      id: string;
      parentMessageId: string;
      authorName: string;
      starterExcerpt: string | null;
      replyCount: number;
      unreadCount: number;
    }>;
  }> {
    return this.request(`/api/v1/conversations/${conversationId}/threads`);
  }

  search(query: { q: string; scope?: "community" | "dm"; communityId?: string; limit?: number }): Promise<{ hits: SearchHit[] }> {
    const params = new URLSearchParams({ q: query.q });
    if (query.scope) params.set("scope", query.scope);
    if (query.communityId) params.set("communityId", query.communityId);
    if (query.limit) params.set("limit", String(query.limit));
    return this.request(`/api/v1/search?${params.toString()}`);
  }

  notifications(): Promise<{ notifications: NotificationView[]; unreadCount: number }> {
    return this.request("/api/v1/notifications");
  }

  markNotificationRead(id: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/notifications/${id}/read`, { method: "POST" });
  }

  markAllNotificationsRead(): Promise<{ ok: true }> {
    return this.request("/api/v1/notifications/read", { method: "POST" });
  }

  notificationPreferences(): Promise<NotificationPreferenceView> {
    return this.request("/api/v1/notifications/preferences");
  }

  updateNotificationPreferences(input: NotificationPreferenceInput): Promise<NotificationPreferenceView> {
    return this.request("/api/v1/notifications/preferences", { method: "PATCH", body: JSON.stringify(input) });
  }

  forumPosts(channelId: string): Promise<{ posts: ForumPostView[] }> {
    return this.request(`/api/v1/channels/${channelId}/posts`);
  }

  forumPost(channelId: string, postId: string): Promise<ForumPostDetail> {
    return this.request(`/api/v1/channels/${channelId}/posts/${postId}`);
  }

  createForumPost(channelId: string, input: CreateForumPostInput): Promise<ForumPostDetail> {
    return this.request(`/api/v1/channels/${channelId}/posts`, { method: "POST", body: JSON.stringify(input) });
  }

  replyForumPost(channelId: string, postId: string, input: CreateForumReplyInput): Promise<ForumPostDetail> {
    return this.request(`/api/v1/channels/${channelId}/posts/${postId}/replies`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  createPoll(conversationId: string, input: CreatePollInput): Promise<MessageView> {
    return this.request(`/api/v1/conversations/${conversationId}/polls`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  votePoll(pollId: string, optionId: string): Promise<PollView> {
    return this.request(`/api/v1/polls/${pollId}/votes`, {
      method: "POST",
      body: JSON.stringify({ optionId }),
    });
  }

  closePoll(pollId: string): Promise<PollView> {
    return this.request(`/api/v1/polls/${pollId}/close`, { method: "POST" });
  }

  bookmarks(): Promise<{ bookmarks: BookmarkListItem[] }> {
    return this.request("/api/v1/bookmarks");
  }

  bookmark(messageId: string): Promise<{ ok: true }> {
    return this.request("/api/v1/bookmarks", { method: "PUT", body: JSON.stringify({ messageId }) });
  }

  unbookmark(messageId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/bookmarks/${messageId}`, { method: "DELETE" });
  }

  communityVoice(communityId: string): Promise<CommunityVoiceRoster> {
    return this.request(`/api/v1/communities/${communityId}/voice`);
  }

  voiceToken(channelId: string): Promise<VoiceTokenResponse> {
    return this.request(`/api/v1/channels/${channelId}/voice/token`, { method: "POST" });
  }

  voiceRoster(channelId: string): Promise<VoiceRoster> {
    return this.request(`/api/v1/channels/${channelId}/voice`);
  }

  voiceHeartbeat(channelId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/channels/${channelId}/voice/heartbeat`, { method: "POST" });
  }

  voiceState(channelId: string, input: VoiceStateInput): Promise<VoiceRoster> {
    return this.request(`/api/v1/channels/${channelId}/voice/state`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  }

  voiceLeave(channelId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/channels/${channelId}/voice/leave`, { method: "POST" });
  }

  callToken(conversationId: string): Promise<VoiceTokenResponse> {
    return this.request(`/api/v1/conversations/${conversationId}/call/token`, { method: "POST" });
  }

  callRoster(conversationId: string): Promise<VoiceRoster> {
    return this.request(`/api/v1/conversations/${conversationId}/call`);
  }

  callHeartbeat(conversationId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/conversations/${conversationId}/call/heartbeat`, { method: "POST" });
  }

  callState(conversationId: string, input: VoiceStateInput): Promise<VoiceRoster> {
    return this.request(`/api/v1/conversations/${conversationId}/call/state`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  }

  callLeave(conversationId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/conversations/${conversationId}/call/leave`, { method: "POST" });
  }

  bots(): Promise<{ bots: BotSummary[] }> {
    return this.request("/api/v1/developers/bots");
  }

  createBot(input: CreateBotInput): Promise<BotSummary> {
    return this.request("/api/v1/developers/bots", { method: "POST", body: JSON.stringify(input) });
  }

  bot(botId: string): Promise<BotDetail> {
    return this.request(`/api/v1/developers/bots/${botId}`);
  }

  updateBot(botId: string, input: UpdateBotInput): Promise<BotSummary> {
    return this.request(`/api/v1/developers/bots/${botId}`, { method: "PATCH", body: JSON.stringify(input) });
  }

  deleteBot(botId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/developers/bots/${botId}`, { method: "DELETE" });
  }

  createBotToken(botId: string, input: CreateBotTokenInput = {}): Promise<CreatedBotToken> {
    return this.request(`/api/v1/developers/bots/${botId}/tokens`, { method: "POST", body: JSON.stringify(input) });
  }

  revokeBotToken(botId: string, tokenId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/developers/bots/${botId}/tokens/${tokenId}`, { method: "DELETE" });
  }

  botCommands(botId: string): Promise<{ commands: SlashCommandView[] }> {
    return this.request(`/api/v1/developers/bots/${botId}/commands`);
  }

  createCommand(botId: string, input: CreateCommandInput): Promise<SlashCommandView> {
    return this.request(`/api/v1/developers/bots/${botId}/commands`, { method: "POST", body: JSON.stringify(input) });
  }

  deleteCommand(botId: string, commandId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/developers/bots/${botId}/commands/${commandId}`, { method: "DELETE" });
  }

  communityBots(communityId: string): Promise<{ bots: BotInstallView[] }> {
    return this.request(`/api/v1/communities/${communityId}/bots`);
  }

  installBot(communityId: string, input: InstallBotInput): Promise<BotInstallView> {
    return this.request(`/api/v1/communities/${communityId}/bots`, { method: "POST", body: JSON.stringify(input) });
  }

  removeBot(communityId: string, botId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/communities/${communityId}/bots/${botId}`, { method: "DELETE" });
  }

  communityCommands(communityId: string): Promise<{ commands: SlashCommandView[] }> {
    return this.request(`/api/v1/communities/${communityId}/commands`);
  }

  invokeCommand(conversationId: string, input: InvokeCommandInput): Promise<CommandInteractionView> {
    return this.request(`/api/v1/conversations/${conversationId}/commands`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  myBotCommands(): Promise<{ commands: SlashCommandView[] }> {
    return this.request("/api/v1/bots/@me/commands");
  }

  botInteractions(): Promise<{ interactions: CommandInteractionView[] }> {
    return this.request("/api/v1/bots/@me/interactions");
  }

  respondInteraction(interactionId: string, input: RespondInteractionInput): Promise<{ message: MessageView }> {
    return this.request(`/api/v1/bots/@me/interactions/${interactionId}`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  webhooks(communityId: string): Promise<{ webhooks: IncomingWebhookView[] }> {
    return this.request(`/api/v1/communities/${communityId}/webhooks`);
  }

  createWebhook(communityId: string, channelId: string, input: CreateWebhookInput): Promise<CreatedIncomingWebhook> {
    return this.request(`/api/v1/communities/${communityId}/channels/${channelId}/webhooks`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  revokeWebhook(communityId: string, webhookId: string): Promise<{ ok: true }> {
    return this.request(`/api/v1/communities/${communityId}/webhooks/${webhookId}`, { method: "DELETE" });
  }

  executeWebhook(webhookId: string, token: string, input: WebhookMessageInput): Promise<MessageView> {
    return this.request(`/api/v1/webhooks/${webhookId}/${encodeURIComponent(token)}`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  private sendFile<T>(path: string, file: UploadFile): Promise<T> {
    const body = new FormData();
    body.append("file", file, file.name && file.name.length > 0 ? file.name : "image");
    return this.request(path, { method: "POST", body });
  }

  private resolve(path: string): string {
    const base = this.options.baseUrl?.replace(/\/$/, "") ?? "";
    if (!base) return path;
    return `${base}${path}`;
  }

  private async request<T = any>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }
    const botToken = this.options.getBotToken?.();
    const sessionToken = this.options.getSessionToken?.();
    if (botToken) headers.set("authorization", `Bot ${botToken}`);
    else if (sessionToken) headers.set("authorization", `Bearer ${sessionToken}`);

    const response = await (this.options.fetchImpl ?? fetch)(this.resolve(path), {
      ...init,
      headers,
      credentials: "include",
    });

    const text = await response.text();
    const data = text ? (JSON.parse(text) as ApiErrorBody & T) : null;
    if (!response.ok) {
      const message = readableMessage(data) ?? response.statusText;
      throw new ApiError(response.status, message, data?.issues);
    }
    return data as T;
  }
}

type UploadFile = Blob & { name?: string };

function readableMessage(data: ApiErrorBody | null): string | undefined {
  if (!data) return undefined;
  if (Array.isArray(data.message)) return data.message.join(", ");
  if (typeof data.message === "string") return data.message;
  return undefined;
}
