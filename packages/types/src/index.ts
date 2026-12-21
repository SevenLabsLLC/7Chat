export type PresenceStatus = "online" | "idle" | "dnd" | "offline";

export type PermissionName =
  | "ViewCommunity"
  | "SendMessages"
  | "ManageChannels"
  | "ManageCommunity"
  | "ManageRoles"
  | "ModerateMembers"
  | "Administrator"
  | "ViewChannel"
  | "CreateInvite"
  | "ViewAuditLog";

export interface PublicUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  emailVerified: boolean;
  /** Server-assigned. Clients cannot grant this. */
  staff: boolean;
  createdAt: string;
  bio: string;
  /** Saved status preference. Live presence is PublicProfile.status. */
  status: PresenceStatus;
  customStatus: string | null;
  pronouns: string | null;
  accentColor: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  /** True for a bot account. Bot accounts do not sign in with a password. */
  bot: boolean;
}

/** Another person's profile. status is the live presence value, not the saved preference. */
export interface PublicProfile {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  status: PresenceStatus;
  preference: PresenceStatus;
  customStatus: string | null;
  pronouns: string | null;
  accentColor: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  bot: boolean;
}

/** Web clients keep the session in an httpOnly cookie and may ignore sessionToken. Native clients store sessionToken. */
export interface AuthSession {
  user: PublicUser;
  sessionToken: string;
  expiresAt: string;
}

export interface AdminUserRow {
  id: string;
  email: string;
  username: string;
  displayName: string;
  emailVerified: boolean;
  staff: boolean;
  createdAt: string;
}

export interface AdminCommunityRow {
  id: string;
  name: string;
  visibility: "public" | "private";
  ownerUsername: string;
  memberCount: number;
}

export interface HealthReport {
  status: "ok" | "degraded";
  checks: {
    database: "up" | "down";
    redis: "up" | "down";
  };
}

export const serviceStates = ["scaffold", "ok", "degraded"] as const;
export type ServiceState = (typeof serviceStates)[number];

export interface ServiceStatus {
  service: string;
  state: ServiceState;
  detail: string;
}

export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  issues?: Array<{ path: Array<string | number>; message: string }>;
}

export interface CommunitySummary {
  id: string;
  name: string;
  description: string;
  iconUrl: string | null;
  bannerUrl: string | null;
  visibility: "public" | "private";
  ownerId: string;
  createdAt: string;
  memberCount?: number;
}

export interface CategorySummary {
  id: string;
  name: string;
  position: number;
}

export interface ChannelSummary {
  id: string;
  communityId: string;
  categoryId: string | null;
  name: string;
  topic: string;
  position: number;
  type: "text" | "forum" | "voice";
  conversationId: string;
  unreadCount: number;
  restricted: boolean;
  /** Seconds a member must wait between messages in a text channel. 0 means off. */
  slowModeSeconds: number;
}

export interface CommunityDetail {
  community: CommunitySummary;
  categories: CategorySummary[];
  channels: ChannelSummary[];
  permissions: PermissionName[];
}

export interface VoiceParticipantView {
  userId: string;
  displayName: string;
  microphone: boolean;
  deafened: boolean;
  camera: boolean;
  screen: boolean;
  joinedAt: string;
}

export interface VoiceRoster {
  room: string;
  kind: "channel" | "dm" | "group";
  channelId: string | null;
  conversationId: string | null;
  participants: VoiceParticipantView[];
}

export interface VoiceTokenResponse {
  url: string;
  token: string;
  room: string;
  identity: string;
  displayName: string;
  kind: "channel" | "dm" | "group";
  channelId: string | null;
  conversationId: string | null;
  expiresAt: string;
}

export interface CommunityVoiceRoster {
  channels: Array<{ channelId: string; participants: VoiceParticipantView[] }>;
}

/** Ids only. Participant names stay on the authorized roster routes. */
export interface VoiceChangedEvent {
  channelId: string | null;
  conversationId: string | null;
  communityId: string | null;
}

export interface RoleSummary {
  id: string;
  communityId: string;
  name: string;
  color: string | null;
  position: number;
  isDefault: boolean;
  allow: PermissionName[];
  deny: PermissionName[];
}

export interface MemberSummary {
  user: PublicProfile;
  roleIds: string[];
  owner: boolean;
  /** Active timeout end, or null when the member can send. */
  timeoutUntil: string | null;
}

export interface InviteSummary {
  id: string;
  code: string;
  communityId: string;
  revokedAt: string | null;
  expiresAt: string | null;
  maxUses: number | null;
  useCount: number;
  createdAt: string;
}

export interface MessageMention {
  userId: string;
  username: string;
}

export interface MessageReplyPreview {
  id: string;
  authorName: string;
  excerpt: string | null;
}

export interface AttachmentView {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  /** Always "not_scanned". 7Chat does not run a malware scanner. */
  scanStatus: "not_scanned";
  url: string;
}

export interface ReactionSummary {
  emoji: string;
  count: number;
  userIds: string[];
}

export interface PollOptionView {
  id: string;
  label: string;
  count: number;
}

export interface PollView {
  id: string;
  question: string;
  closed: boolean;
  /** A voter may replace their single vote until the poll is closed. */
  voteChangeAllowed: boolean;
  options: PollOptionView[];
  /** Set for the caller on HTTP responses. Live updates recompute this in the client. */
  myOptionId: string | null;
}

export interface ThreadSummary {
  id: string;
  replyCount: number;
  unreadCount: number;
}

export interface MessageView {
  id: string;
  conversationId: string;
  author: PublicProfile;
  content: string | null;
  deleted: boolean;
  replyTo: MessageReplyPreview | null;
  mentions: MessageMention[];
  attachments: AttachmentView[];
  reactions: ReactionSummary[];
  poll: PollView | null;
  thread: ThreadSummary | null;
  bookmarked: boolean;
  /** True when this message is pinned in its conversation. */
  pinned: boolean;
  createdAt: string;
  editedAt: string | null;
  /** Set when an incoming webhook posted the message. The author profile is the creator; displayName is the webhook label. */
  webhook: { id: string | null; name: string } | null;
}

export interface MessagePage {
  messages: MessageView[];
  /** Id to pass as `cursor` to load older messages. Null when this page already includes the oldest. */
  nextCursor: string | null;
  /** Id to pass as `newer` to load newer messages. Null when this page already includes the latest. */
  newerCursor: string | null;
}

export interface ConversationDetail {
  id: string;
  kind: "channel" | "dm" | "group" | "thread";
  name: string | null;
  communityId: string | null;
  channelId: string | null;
  canSend: boolean;
  /** True when the caller may pin or unpin in this conversation. */
  canPin: boolean;
  muted: boolean;
  members: PublicProfile[];
  unreadCount: number;
}

export interface ConversationSummary {
  id: string;
  kind: "dm" | "group";
  name: string | null;
  members: PublicProfile[];
  unreadCount: number;
  lastMessage: {
    id: string;
    content: string | null;
    createdAt: string;
    authorId: string;
  } | null;
}

export interface FriendRequestSummary {
  id: string;
  user: PublicProfile;
  createdAt: string;
}

export interface FriendList {
  friends: PublicProfile[];
  incoming: FriendRequestSummary[];
  outgoing: FriendRequestSummary[];
  blocked: PublicProfile[];
}

export interface RealtimeMessageEvent {
  message: MessageView;
}

export interface RealtimeDeleteEvent {
  conversationId: string;
  messageId: string;
}

export interface RealtimeTypingEvent {
  conversationId: string;
  userId: string;
  displayName: string;
  active: boolean;
}

export interface RealtimePresenceEvent {
  userId: string;
  status: PresenceStatus;
  customStatus: string | null;
}

export interface ReactionUpdateEvent {
  conversationId: string;
  messageId: string;
  reactions: ReactionSummary[];
}

export interface PollUpdateEvent {
  conversationId: string;
  messageId: string;
  actorId: string;
  optionId: string | null;
  poll: Omit<PollView, "myOptionId">;
}

export interface ThreadUpdateEvent {
  parentConversationId: string;
  parentMessageId: string;
  threadId: string;
  replyCount: number;
  authorId: string;
}

export interface SearchHit {
  message: MessageView;
  kind: "channel" | "dm" | "group" | "thread";
  communityId: string | null;
  channelId: string | null;
  conversationId: string;
}

export interface NotificationView {
  id: string;
  kind: "mention" | "reply" | "friend_request";
  title: string;
  body: string;
  actorId: string | null;
  communityId: string | null;
  channelId: string | null;
  conversationId: string | null;
  messageId: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationPreferenceView {
  quietHoursStart: number | null;
  quietHoursEnd: number | null;
  quietHoursZone: string | null;
  /** Quiet hours are stored and not applied. */
  quietHoursEnforced: false;
  email: "not_implemented";
  browserPush: "not_implemented";
}

export interface ForumReplyView {
  id: string;
  content: string;
  author: PublicProfile;
  createdAt: string;
}

export interface ForumPostView {
  id: string;
  channelId: string;
  title: string;
  content: string;
  author: PublicProfile;
  createdAt: string;
  replyCount: number;
}

export interface ForumPostDetail extends ForumPostView {
  replies: ForumReplyView[];
}

export interface BookmarkListItem {
  message: MessageView;
  kind: "channel" | "dm" | "group" | "thread";
  communityId: string | null;
  channelId: string | null;
  conversationId: string;
  savedAt: string;
}

export type AuditAction =
  | "member_warn"
  | "member_timeout"
  | "member_kick"
  | "member_ban"
  | "member_unban"
  | "ban_rejoin_blocked"
  | "ban_appeal_submit"
  | "ban_appeal_accept"
  | "ban_appeal_deny"
  | "slow_mode_update"
  | "keyword_add"
  | "keyword_remove"
  | "keyword_block"
  | "report_create"
  | "report_review";

export interface WarningView {
  id: string;
  communityId: string;
  communityName: string;
  userId: string;
  username: string;
  actorId: string;
  actorUsername: string;
  reason: string;
  createdAt: string;
}

export interface BanView {
  id: string;
  communityId: string;
  communityName: string;
  userId: string;
  username: string;
  reason: string;
  createdAt: string;
  appeal: { id: string; status: "open" | "accepted" | "denied"; body: string } | null;
}

export interface AppealView {
  id: string;
  banId: string;
  communityId: string;
  userId: string;
  username: string;
  body: string;
  status: "open" | "accepted" | "denied";
  createdAt: string;
  decidedAt: string | null;
}

export interface KeywordView {
  id: string;
  communityId: string;
  phrase: string;
  createdAt: string;
}

export interface AuditEventView {
  id: string;
  communityId: string | null;
  communityName: string | null;
  actorId: string;
  actorUsername: string;
  action: AuditAction;
  targetUserId: string | null;
  targetUsername: string | null;
  channelId: string | null;
  messageId: string | null;
  summary: string;
  createdAt: string;
}

export interface ReportView {
  id: string;
  reporterId: string;
  reporterUsername: string;
  communityId: string | null;
  communityName: string | null;
  targetType: "message" | "user";
  messageId: string | null;
  targetUserId: string | null;
  targetUsername: string | null;
  reason: string;
  status: "open" | "reviewed";
  createdAt: string;
  reviewedAt: string | null;
}

export interface BotSummary {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  description: string;
  createdAt: string;
}

export interface BotDetail extends BotSummary {
  tokens: BotTokenSummary[];
  commands: SlashCommandView[];
}

export interface BotTokenSummary {
  id: string;
  label: string;
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
}

/** The raw token is returned once, from the create route. */
export interface CreatedBotToken extends BotTokenSummary {
  token: string;
}

export interface SlashCommandView {
  id: string;
  botId: string;
  name: string;
  description: string;
  botUsername?: string;
  botName?: string;
}

export interface BotInstallView {
  botId: string;
  username: string;
  displayName: string;
  description: string;
  installedAt: string;
}

export interface IncomingWebhookView {
  id: string;
  communityId: string;
  channelId: string;
  name: string;
  createdAt: string;
}

/** The raw token and execute path are returned once, from the create route. */
export interface CreatedIncomingWebhook extends IncomingWebhookView {
  token: string;
  executePath: string;
}

export interface CommandInteractionView {
  id: string;
  commandId: string;
  commandName: string;
  botId: string;
  communityId: string;
  channelId: string;
  conversationId: string;
  invokerId: string;
  invokerUsername: string;
  argument: string;
  createdAt: string;
}
