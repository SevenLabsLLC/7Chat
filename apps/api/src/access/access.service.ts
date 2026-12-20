import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { ChannelType } from "@prisma/client";
import {
  hasPermission,
  Permission,
  resolveChannelPermissions,
  type ChannelOverrideGrant,
  type RoleGrant,
} from "@7chat/permissions";
import { PrismaService } from "../prisma/prisma.service";

export interface CommunityAccess {
  communityId: string;
  userId: string;
  isOwner: boolean;
  permissions: bigint;
  grants: RoleGrant[];
  defaultRoleId: string | null;
}

export interface ConversationAccess {
  conversationId: string;
  kind: "channel" | "dm" | "group" | "thread";
  userId: string;
  communityId: string | null;
  channelId: string | null;
  channelType: ChannelType | null;
  permissions: bigint;
  memberIds: string[];
  parentMessageId: string | null;
  parentConversationId: string | null;
}

@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  async loadCommunity(userId: string, communityId: string): Promise<CommunityAccess> {
    const community = await this.prisma.community.findUnique({
      where: { id: communityId },
      include: {
        roles: true,
        members: { where: { userId }, take: 1 },
      },
    });
    if (!community) throw new NotFoundException("Community not found");

    const isOwner = community.ownerId === userId;
    if (!isOwner && community.members.length === 0) {
      throw new ForbiddenException("You are not a member of this community");
    }

    const assignments = await this.prisma.roleAssignment.findMany({
      where: { communityId, userId },
      select: { roleId: true },
    });
    const assigned = new Set(assignments.map((row) => row.roleId));
    const grants: RoleGrant[] = community.roles
      .filter((role) => role.isDefault || assigned.has(role.id))
      .map((role) => ({
        id: role.id,
        allow: role.allow,
        deny: role.deny,
        position: role.position,
        isDefault: role.isDefault,
      }));

    const permissions = resolveChannelPermissions({
      isOwner,
      userId,
      roles: grants,
      overrides: [],
    });
    if (!hasPermission(permissions, Permission.ViewCommunity)) {
      throw new ForbiddenException("Missing required permission");
    }

    return {
      communityId,
      userId,
      isOwner,
      permissions,
      grants,
      defaultRoleId: community.roles.find((role) => role.isDefault)?.id ?? null,
    };
  }

  async assertCommunity(userId: string, communityId: string, required: bigint): Promise<CommunityAccess> {
    const access = await this.loadCommunity(userId, communityId);
    if (!hasPermission(access.permissions, required)) {
      throw new ForbiddenException("Missing required permission");
    }
    return access;
  }

  async assertChannel(userId: string, channelId: string, required: bigint) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      include: { overrides: true, conversation: { select: { id: true } } },
    });
    if (!channel || !channel.conversation) throw new NotFoundException("Channel not found");

    const community = await this.loadCommunity(userId, channel.communityId);
    const overrides: ChannelOverrideGrant[] = channel.overrides.map((override) => ({
      targetType: override.targetType,
      targetId: override.targetId,
      allow: override.allow,
      deny: override.deny,
    }));
    const permissions = resolveChannelPermissions({
      isOwner: community.isOwner,
      userId,
      roles: community.grants,
      overrides,
    });
    if (!hasPermission(permissions, required)) {
      throw new ForbiddenException("Missing required permission");
    }
    return { channel, community, permissions, conversationId: channel.conversation.id };
  }

  async assertConversation(
    userId: string,
    conversationId: string,
    mode: "read" | "write",
    depth = 0,
  ): Promise<ConversationAccess> {
    if (depth > 2) throw new NotFoundException("Thread not found");
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { members: { select: { userId: true } } },
    });
    if (!conversation) throw new NotFoundException("Conversation not found");

    if (conversation.kind === "thread") {
      if (!conversation.parentMessageId) throw new NotFoundException("Thread not found");
      const parent = await this.prisma.message.findUnique({
        where: { id: conversation.parentMessageId },
        select: { id: true, conversationId: true },
      });
      if (!parent) throw new NotFoundException("Thread not found");
      const parentAccess = await this.assertConversation(userId, parent.conversationId, mode, depth + 1);
      return {
        ...parentAccess,
        conversationId,
        kind: "thread",
        parentMessageId: parent.id,
        parentConversationId: parent.conversationId,
      };
    }

    if (conversation.kind === "channel") {
      if (!conversation.channelId) throw new NotFoundException("Channel not found");
      const required = mode === "write" ? Permission.ViewChannel | Permission.SendMessages : Permission.ViewChannel;
      const channel = await this.assertChannel(userId, conversation.channelId, required);
      if (mode === "write" && channel.channel.type === "voice") {
        throw new BadRequestException("Voice channels do not accept messages");
      }
      return {
        conversationId,
        kind: "channel",
        userId,
        communityId: channel.channel.communityId,
        channelId: channel.channel.id,
        channelType: channel.channel.type,
        permissions: channel.permissions,
        memberIds: [],
        parentMessageId: null,
        parentConversationId: null,
      };
    }

    const memberIds = conversation.members.map((member) => member.userId);
    if (!memberIds.includes(userId)) {
      throw new ForbiddenException("You are not in this conversation");
    }
    if (conversation.kind === "dm") {
      const other = memberIds.find((id) => id !== userId);
      if (other && (await this.isBlocked(userId, other))) {
        throw new ForbiddenException("You cannot message this person");
      }
    }
    return {
      conversationId,
      kind: conversation.kind,
      userId,
      communityId: null,
      channelId: null,
      channelType: null,
      permissions: Permission.ViewChannel | Permission.SendMessages,
      memberIds,
      parentMessageId: null,
      parentConversationId: null,
    };
  }

  async canReadConversation(userId: string, conversationId: string): Promise<boolean> {
    try {
      await this.assertConversation(userId, conversationId, "read");
      return true;
    } catch (error) {
      if (error instanceof ForbiddenException || error instanceof NotFoundException) return false;
      throw error;
    }
  }

  /**
   * Conversation ids the caller can read: visible channels, their threads, and direct or group chats.
   * A private channel the caller cannot view is omitted, and so are its threads.
   */
  async readableConversationIds(
    userId: string,
    scope: { communityId?: string; includeChannels: boolean; includeDirect: boolean },
  ): Promise<string[]> {
    const ids = new Set<string>();
    if (scope.includeChannels) {
      const memberships = await this.prisma.communityMember.findMany({
        where: { userId, ...(scope.communityId ? { communityId: scope.communityId } : {}) },
        select: { communityId: true },
      });
      for (const membership of memberships) {
        let access: CommunityAccess;
        try {
          access = await this.loadCommunity(userId, membership.communityId);
        } catch (error) {
          if (error instanceof ForbiddenException || error instanceof NotFoundException) continue;
          throw error;
        }
        const channels = await this.prisma.channel.findMany({
          where: { communityId: membership.communityId },
          include: { overrides: true, conversation: { select: { id: true } } },
        });
        for (const channel of channels) {
          if (!channel.conversation) continue;
          const permissions = resolveChannelPermissions({
            isOwner: access.isOwner,
            userId,
            roles: access.grants,
            overrides: channel.overrides.map((override) => ({
              targetType: override.targetType,
              targetId: override.targetId,
              allow: override.allow,
              deny: override.deny,
            })),
          });
          if (hasPermission(permissions, Permission.ViewChannel)) ids.add(channel.conversation.id);
        }
      }
    }
    if (scope.includeDirect && !scope.communityId) {
      const memberships = await this.prisma.conversationMember.findMany({
        where: { userId, conversation: { kind: { in: ["dm", "group"] } } },
        include: { conversation: { include: { members: { select: { userId: true } } } } },
      });
      for (const membership of memberships) {
        const conversation = membership.conversation;
        if (conversation.kind === "dm") {
          const other = conversation.members.find((member) => member.userId !== userId)?.userId;
          if (other && (await this.isBlocked(userId, other))) continue;
        }
        ids.add(conversation.id);
      }
    }
    if (ids.size > 0) {
      const threads = await this.prisma.conversation.findMany({
        where: { kind: "thread", parentMessage: { conversationId: { in: [...ids] } } },
        select: { id: true },
      });
      for (const thread of threads) ids.add(thread.id);
    }
    return [...ids];
  }

  /**
   * User ids that may receive live events for this conversation.
   * Channel and thread events go only to members who still have ViewChannel.
   */
  async realtimeUserIds(access: ConversationAccess): Promise<string[]> {
    if (access.communityId && access.channelId) {
      return this.channelViewerIds(access.communityId, access.channelId);
    }
    return access.memberIds;
  }

  async channelViewerIds(communityId: string, channelId: string): Promise<string[]> {
    const [community, assignments, channel] = await Promise.all([
      this.prisma.community.findUnique({
        where: { id: communityId },
        include: { roles: true, members: { select: { userId: true } } },
      }),
      this.prisma.roleAssignment.findMany({
        where: { communityId },
        select: { userId: true, roleId: true },
      }),
      this.prisma.channel.findUnique({
        where: { id: channelId },
        include: { overrides: true },
      }),
    ]);
    if (!community || !channel || channel.communityId !== communityId) return [];
    const overrides: ChannelOverrideGrant[] = channel.overrides.map((override) => ({
      targetType: override.targetType,
      targetId: override.targetId,
      allow: override.allow,
      deny: override.deny,
    }));
    const rolesByUser = new Map<string, Set<string>>();
    for (const assignment of assignments) {
      const set = rolesByUser.get(assignment.userId) ?? new Set<string>();
      set.add(assignment.roleId);
      rolesByUser.set(assignment.userId, set);
    }
    return community.members.flatMap((member) => {
      const assigned = rolesByUser.get(member.userId) ?? new Set<string>();
      const grants: RoleGrant[] = community.roles
        .filter((role) => role.isDefault || assigned.has(role.id))
        .map((role) => ({
          id: role.id,
          allow: role.allow,
          deny: role.deny,
          position: role.position,
          isDefault: role.isDefault,
        }));
      const permissions = resolveChannelPermissions({
        isOwner: community.ownerId === member.userId,
        userId: member.userId,
        roles: grants,
        overrides,
      });
      return hasPermission(permissions, Permission.ViewChannel) ? [member.userId] : [];
    });
  }

  async isBlocked(leftId: string, rightId: string): Promise<boolean> {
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
