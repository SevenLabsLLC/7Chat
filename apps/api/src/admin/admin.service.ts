import { Injectable, NotFoundException } from "@nestjs/common";
import type { AdminCommunityRow, AdminUserRow } from "@7chat/types";
import { PrismaService } from "../prisma/prisma.service";
import { SessionService } from "../auth/session.service";

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  async users(): Promise<{ users: AdminUserRow[] }> {
    const users = await this.prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        emailVerifiedAt: true,
        staff: true,
        createdAt: true,
      },
    });
    return {
      users: users.map((user) => ({
        id: user.id,
        email: user.email,
        username: user.username,
        displayName: user.displayName,
        emailVerified: user.emailVerifiedAt != null,
        staff: user.staff,
        createdAt: user.createdAt.toISOString(),
      })),
    };
  }

  async communities(): Promise<{ communities: AdminCommunityRow[] }> {
    const communities = await this.prisma.community.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        owner: { select: { username: true } },
        _count: { select: { members: true } },
      },
    });
    return {
      communities: communities.map((community) => ({
        id: community.id,
        name: community.name,
        visibility: community.visibility,
        ownerUsername: community.owner.username,
        memberCount: community._count.members,
      })),
    };
  }

  async revokeSessions(userId: string): Promise<{ ok: true; revoked: number }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw new NotFoundException("User not found");
    const revoked = await this.sessions.revokeAllForUser(userId);
    return { ok: true, revoked };
  }
}
