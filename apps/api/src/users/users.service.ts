import { Injectable, NotFoundException } from "@nestjs/common";
import type { PublicProfile, PublicUser } from "@7chat/types";
import type { UpdateProfileInput } from "@7chat/validation";
import type { UploadedFile } from "../attachments/attachments.service";
import { toPublicProfile, toPublicUser, type UserRecord } from "../common/public-user";
import { ImageMediaService } from "../media/image-media.service";
import { PrismaService } from "../prisma/prisma.service";
import { PresenceService } from "../realtime/presence.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presence: PresenceService,
    private readonly realtime: RealtimeGateway,
    private readonly images: ImageMediaService,
  ) {}

  async updateMe(userId: string, input: UpdateProfileInput): Promise<PublicUser> {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) throw new NotFoundException("User not found");
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        displayName: input.displayName,
        bio: input.bio,
        status: input.status,
        customStatus: input.customStatus,
        pronouns: input.pronouns,
        accentColor: input.accentColor,
        avatarUrl: input.avatarUrl,
        bannerUrl: input.bannerUrl,
      },
    });
    await this.images.releaseIfReplaced(existing.avatarUrl, input.avatarUrl, "users", userId, "avatar");
    await this.images.releaseIfReplaced(existing.bannerUrl, input.bannerUrl, "users", userId, "banner");
    await this.presence.setPreference(user.id, user.status, user.customStatus);
    await this.realtime.publishPresence(user.id);
    return toPublicUser(user);
  }

  async setImage(userId: string, kind: "avatar" | "banner", file: UploadedFile): Promise<PublicUser> {
    return toPublicUser(await this.images.replaceUser(userId, kind, file));
  }

  async clearImage(userId: string, kind: "avatar" | "banner"): Promise<PublicUser> {
    return toPublicUser(await this.images.clearUser(userId, kind));
  }

  async profileByUsername(username: string, viewerId: string): Promise<PublicProfile> {
    const user = await this.prisma.user.findUnique({ where: { username } });
    if (!user) throw new NotFoundException("User not found");
    const profiles = await this.profilesFor([user], viewerId);
    const profile = profiles.get(user.id);
    if (!profile) throw new NotFoundException("User not found");
    return profile;
  }

  async profilesFor(users: UserRecord[], _viewerId?: string): Promise<Map<string, PublicProfile>> {
    const displayed = await this.presence.displayedFor(users.map((user) => user.id));
    return new Map(users.map((user) => [user.id, toPublicProfile(user, displayed.get(user.id) ?? "offline")]));
  }
}
