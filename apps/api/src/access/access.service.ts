import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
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
  kind: "channel" | "dm" | "group";
  userId: string;
  communityId: string | null;
  channelId: string | null;
  permissions: bigint;
  memberIds: string[];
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

  async assertConversation(userId: string, conversationId: string, mode: "read" | "write"): Promise<ConversationAccess> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { members: { select: { userId: true } } },
    });
    if (!conversation) throw new NotFoundException("Conversation not found");

    if (conversation.kind === "channel") {
      if (!conversation.channelId) throw new NotFoundException("Channel not found");
      const required = mode === "write" ? Permission.ViewChannel | Permission.SendMessages : Permission.ViewChannel;
      const channel = await this.assertChannel(userId, conversation.channelId, required);
      return {
        conversationId,
        kind: "channel",
        userId,
        communityId: channel.channel.communityId,
        channelId: channel.channel.id,
        permissions: channel.permissions,
        memberIds: [],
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
      permissions: Permission.ViewChannel | Permission.SendMessages,
      memberIds,
    };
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
