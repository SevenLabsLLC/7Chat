import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { FriendList, FriendRequestSummary, PublicProfile } from "@7chat/types";
import { Prisma } from "@prisma/client";
import { NotificationsService } from "../notifications/notifications.service";
import { UsersService } from "../users/users.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class FriendsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(userId: string): Promise<FriendList> {
    const relations = await this.prisma.userRelation.findMany({
      where: { OR: [{ fromUserId: userId }, { toUserId: userId }] },
      include: { fromUser: true, toUser: true },
      orderBy: { createdAt: "desc" },
    });
    const profiles = await this.users.profilesFor([
      ...relations.map((relation) => relation.fromUser),
      ...relations.map((relation) => relation.toUser),
    ]);
    const friends: PublicProfile[] = [];
    const incoming: FriendRequestSummary[] = [];
    const outgoing: FriendRequestSummary[] = [];
    const blocked: PublicProfile[] = [];
    for (const relation of relations) {
      if (relation.kind === "friend" && relation.fromUserId === userId) {
        const profile = profiles.get(relation.toUserId);
        if (profile) friends.push(profile);
      } else if (relation.kind === "friend_request" && relation.toUserId === userId) {
        const profile = profiles.get(relation.fromUserId);
        if (profile) incoming.push({ id: relation.id, user: profile, createdAt: relation.createdAt.toISOString() });
      } else if (relation.kind === "friend_request" && relation.fromUserId === userId) {
        const profile = profiles.get(relation.toUserId);
        if (profile) outgoing.push({ id: relation.id, user: profile, createdAt: relation.createdAt.toISOString() });
      } else if (relation.kind === "block" && relation.fromUserId === userId) {
        const profile = profiles.get(relation.toUserId);
        if (profile) blocked.push(profile);
      }
    }
    return { friends, incoming, outgoing, blocked };
  }

  async request(userId: string, username: string) {
    const peer = await this.requirePeer(userId, username);
    if (await this.blocked(userId, peer.id)) {
      throw new ForbiddenException("You cannot send a friend request to this person");
    }
    const existing = await this.prisma.userRelation.findMany({
      where: {
        OR: [
          { fromUserId: userId, toUserId: peer.id },
          { fromUserId: peer.id, toUserId: userId },
        ],
      },
    });
    if (existing.some((row) => row.kind === "friend")) {
      throw new ConflictException("You are already friends");
    }
    const reverse = existing.find((row) => row.kind === "friend_request" && row.fromUserId === peer.id);
    if (reverse) {
      await this.acceptRow(reverse.id, userId);
      return { status: "accepted" as const, requestId: reverse.id };
    }
    if (existing.some((row) => row.kind === "friend_request" && row.fromUserId === userId)) {
      throw new ConflictException("Friend request already sent");
    }
    const created = await this.prisma.userRelation.create({
      data: { fromUserId: userId, toUserId: peer.id, kind: "friend_request" },
    });
    const actor = await this.prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
    await this.notifications.friendRequest({
      recipientId: peer.id,
      actorId: userId,
      actorName: actor?.displayName ?? "Someone",
      relationId: created.id,
    });
    return { status: "pending" as const, requestId: created.id };
  }

  async accept(userId: string, requestId: string) {
    await this.acceptRow(requestId, userId);
    return { ok: true as const };
  }

  async decline(userId: string, requestId: string) {
    const row = await this.requireRequest(requestId);
    if (row.toUserId !== userId) throw new ForbiddenException("Only the recipient can decline this request");
    await this.prisma.userRelation.delete({ where: { id: row.id } });
    return { ok: true as const };
  }

  async cancel(userId: string, requestId: string) {
    const row = await this.requireRequest(requestId);
    if (row.fromUserId !== userId) throw new ForbiddenException("Only the sender can cancel this request");
    await this.prisma.userRelation.delete({ where: { id: row.id } });
    return { ok: true as const };
  }

  async remove(userId: string, peerId: string) {
    const result = await this.prisma.userRelation.deleteMany({
      where: {
        kind: "friend",
        OR: [
          { fromUserId: userId, toUserId: peerId },
          { fromUserId: peerId, toUserId: userId },
        ],
      },
    });
    if (result.count === 0) throw new NotFoundException("Friend not found");
    return { ok: true as const };
  }

  async block(userId: string, username: string) {
    const peer = await this.requirePeer(userId, username);
    await this.prisma.$transaction(async (tx) => {
      await tx.userRelation.deleteMany({
        where: {
          OR: [
            { fromUserId: userId, toUserId: peer.id },
            { fromUserId: peer.id, toUserId: userId },
          ],
        },
      });
      await tx.userRelation.create({
        data: { fromUserId: userId, toUserId: peer.id, kind: "block" },
      });
    });
    return { ok: true as const };
  }

  async unblock(userId: string, peerId: string) {
    const result = await this.prisma.userRelation.deleteMany({
      where: { fromUserId: userId, toUserId: peerId, kind: "block" },
    });
    if (result.count === 0) throw new NotFoundException("Block not found");
    return { ok: true as const };
  }

  async mutual(userId: string, username: string) {
    const other = await this.prisma.user.findUnique({ where: { username } });
    if (!other) throw new NotFoundException("User not found");
    const mine = await this.prisma.userRelation.findMany({
      where: { fromUserId: userId, kind: "friend" },
      select: { toUserId: true },
    });
    const candidateIds = mine.map((row) => row.toUserId).filter((id) => id !== other.id);
    if (candidateIds.length === 0) return { users: [] as PublicProfile[] };
    const shared = await this.prisma.userRelation.findMany({
      where: { fromUserId: other.id, kind: "friend", toUserId: { in: candidateIds } },
      include: { toUser: true },
    });
    const profiles = await this.users.profilesFor(shared.map((row) => row.toUser));
    return {
      users: shared.flatMap((row) => {
        const profile = profiles.get(row.toUserId);
        return profile ? [profile] : [];
      }),
    };
  }

  private async acceptRow(requestId: string, userId: string) {
    const row = await this.requireRequest(requestId);
    if (row.toUserId !== userId) throw new ForbiddenException("Only the recipient can accept this request");
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.userRelation.delete({ where: { id: row.id } });
        await tx.userRelation.createMany({
          data: [
            { fromUserId: row.fromUserId, toUserId: row.toUserId, kind: "friend" },
            { fromUserId: row.toUserId, toUserId: row.fromUserId, kind: "friend" },
          ],
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("You are already friends");
      }
      throw error;
    }
  }

  private async requireRequest(requestId: string) {
    const row = await this.prisma.userRelation.findUnique({ where: { id: requestId } });
    if (!row || row.kind !== "friend_request") throw new NotFoundException("Friend request not found");
    return row;
  }

  private async requirePeer(userId: string, username: string) {
    const peer = await this.prisma.user.findUnique({ where: { username } });
    if (!peer) throw new NotFoundException("User not found");
    if (peer.bot) throw new BadRequestException("Bot accounts cannot be friends");
    if (peer.id === userId) throw new BadRequestException("That username is you");
    return peer;
  }

  private async blocked(leftId: string, rightId: string) {
    const row = await this.prisma.userRelation.findFirst({
      where: {
        kind: "block",
        OR: [
          { fromUserId: leftId, toUserId: rightId },
          { fromUserId: rightId, toUserId: leftId },
        ],
      },
      select: { id: true },
    });
    return row != null;
  }
}
