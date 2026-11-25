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
  | "CreateInvite";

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
  conversationId: string;
  unreadCount: number;
  restricted: boolean;
}

export interface CommunityDetail {
  community: CommunitySummary;
  categories: CategorySummary[];
  channels: ChannelSummary[];
  permissions: PermissionName[];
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

export interface MessageView {
  id: string;
  conversationId: string;
  author: PublicProfile;
  content: string | null;
  deleted: boolean;
  replyTo: MessageReplyPreview | null;
  mentions: MessageMention[];
  createdAt: string;
  editedAt: string | null;
}

export interface MessagePage {
  messages: MessageView[];
  nextCursor: string | null;
}

export interface ConversationDetail {
  id: string;
  kind: "channel" | "dm" | "group";
  name: string | null;
  communityId: string | null;
  channelId: string | null;
  canSend: boolean;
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
