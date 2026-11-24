import type { PublicUser } from "@7chat/types";

export interface UserRecord {
  id: string;
  email: string;
  username: string;
  displayName: string;
  emailVerifiedAt: Date | null;
  createdAt: Date;
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    emailVerified: user.emailVerifiedAt != null,
    createdAt: user.createdAt.toISOString(),
  };
}
