import type { PresenceStatus, PublicProfile, PublicUser } from "@7chat/types";

export interface UserRecord {
  id: string;
  email: string;
  username: string;
  displayName: string;
  emailVerifiedAt: Date | null;
  staff: boolean;
  createdAt: Date;
  bio: string;
  status: PresenceStatus;
  customStatus: string | null;
  pronouns: string | null;
  accentColor: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  bot: boolean;
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    emailVerified: user.emailVerifiedAt != null,
    staff: user.staff,
    createdAt: user.createdAt.toISOString(),
    bio: user.bio,
    status: user.status,
    customStatus: user.customStatus,
    pronouns: user.pronouns,
    accentColor: user.accentColor,
    avatarUrl: user.avatarUrl,
    bannerUrl: user.bannerUrl,
    bot: user.bot,
  };
}

export function toPublicProfile(user: UserRecord, displayed: PresenceStatus): PublicProfile {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    bio: user.bio,
    status: displayed,
    preference: user.status,
    customStatus: user.customStatus,
    pronouns: user.pronouns,
    accentColor: user.accentColor,
    avatarUrl: user.avatarUrl,
    bannerUrl: user.bannerUrl,
    bot: user.bot,
  };
}
