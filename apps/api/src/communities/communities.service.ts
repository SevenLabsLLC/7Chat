import { randomBytes } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  DEFAULT_MEMBER_PERMISSIONS,
  Permission,
  hasPermission,
  permissionNamesFromBits,
  permissionsFromNames,
  resolveChannelPermissions,
} from "@7chat/permissions";
import type {
  ChannelSummary,
  CommunityDetail,
  CommunitySummary,
  InviteSummary,
  MemberSummary,
  RoleSummary,
} from "@7chat/types";
import type {
  AssignRolesInput,
  CreateChannelInput,
  CreateCommunityInput,
  CreateInviteInput,
  ReplaceOverridesInput,
  RoleBodyInput,
  UpdateChannelInput,
  UpdateCommunityInput,
  UpdateRoleInput,
} from "@7chat/validation";
import type { ChannelOverride, Community } from "@prisma/client";
import { AccessService, type CommunityAccess } from "../access/access.service";
import { ImageMediaService } from "../media/image-media.service";
import { MessagesService } from "../messages/messages.service";
import { ModerationService } from "../moderation/moderation.service";
import { PrismaService } from "../prisma/prisma.service";
import { SocketSessionRegistry } from "../realtime/socket-session.registry";
import { UsersService } from "../users/users.service";

const PRIVATE_DENY = Permission.ViewChannel | Permission.SendMessages;

@Injectable()
export class CommunitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly users: UsersService,
    private readonly messages: MessagesService,
    private readonly moderation: ModerationService,
    private readonly images: ImageMediaService,
    private readonly sockets: SocketSessionRegistry,
  ) {}

  async listMine(userId: string): Promise<{ communities: CommunitySummary[] }> {
    const memberships = await this.prisma.communityMember.findMany({
      where: { userId },
      include: { community: true },
      orderBy: { joinedAt: "asc" },
    });
    return { communities: memberships.map((membership) => toSummary(membership.community)) };
  }

  async discover(): Promise<{ communities: CommunitySummary[] }> {
    const rows = await this.prisma.community.findMany({
      where: { visibility: "public" },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { _count: { select: { members: true } } },
    });
    return {
      communities: rows.map((row) => toSummary(row, row._count.members)),
    };
  }

  async create(userId: string, input: CreateCommunityInput): Promise<CommunityDetail> {
    const communityId = await this.prisma.$transaction(async (tx) => {
      const community = await tx.community.create({
        data: {
          name: input.name,
          description: input.description ?? "",
          visibility: input.visibility ?? "public",
          iconUrl: input.iconUrl ?? null,
          bannerUrl: input.bannerUrl ?? null,
          ownerId: userId,
        },
      });
      await tx.communityMember.create({ data: { communityId: community.id, userId } });
      await tx.role.create({
        data: {
          communityId: community.id,
          name: "Members",
          isDefault: true,
          position: 0,
          allow: DEFAULT_MEMBER_PERMISSIONS,
          deny: 0n,
        },
      });
      const category = await tx.category.create({
        data: { communityId: community.id, name: "Text", position: 0 },
      });
      const channel = await tx.channel.create({
        data: {
          communityId: community.id,
          categoryId: category.id,
          name: "general",
          topic: "",
          position: 0,
        },
      });
      await tx.conversation.create({ data: { kind: "channel", channelId: channel.id } });
      return community.id;
    });
    return this.get(userId, communityId);
  }

  async get(userId: string, communityId: string): Promise<CommunityDetail> {
    const access = await this.access.loadCommunity(userId, communityId);
    const community = await this.prisma.community.findUnique({ where: { id: communityId } });
    if (!community) throw new NotFoundException("Community not found");
    const [categories, channels] = await Promise.all([
      this.prisma.category.findMany({ where: { communityId }, orderBy: { position: "asc" } }),
      this.prisma.channel.findMany({
        where: { communityId },
        include: { overrides: true, conversation: true },
        orderBy: { position: "asc" },
      }),
    ]);
    const visible = channels.filter((channel) => {
      const permissions = resolveChannelPermissions({
        isOwner: access.isOwner,
        userId,
        roles: access.grants,
        overrides: channel.overrides.map(toOverride),
      });
      return hasPermission(permissions, Permission.ViewChannel) && channel.conversation;
    });
    const unread = await this.messages.unreadMap(
      userId,
      visible.flatMap((channel) => (channel.conversation ? [channel.conversation.id] : [])),
    );
    const channelViews: ChannelSummary[] = visible.flatMap((channel) => {
      if (!channel.conversation) return [];
      return [
        {
          id: channel.id,
          communityId,
          categoryId: channel.categoryId,
          name: channel.name,
          topic: channel.topic,
          position: channel.position,
          type: channel.type,
          conversationId: channel.conversation.id,
          unreadCount: unread.get(channel.conversation.id) ?? 0,
          restricted: isRestricted(channel.overrides, access.defaultRoleId),
          slowModeSeconds: channel.slowModeSeconds,
        },
      ];
    });
    return {
      community: toSummary(community),
      categories: categories.map((category) => ({
        id: category.id,
        name: category.name,
        position: category.position,
      })),
      channels: channelViews,
      permissions: permissionNamesFromBits(access.permissions),
    };
  }

  async update(userId: string, communityId: string, input: UpdateCommunityInput): Promise<CommunityDetail> {
    await this.access.assertCommunity(userId, communityId, Permission.ManageCommunity);
    const existing = await this.prisma.community.findUnique({ where: { id: communityId } });
    if (!existing) throw new NotFoundException("Community not found");
    await this.prisma.community.update({
      where: { id: communityId },
      data: {
        name: input.name,
        description: input.description,
        visibility: input.visibility,
        iconUrl: input.iconUrl,
        bannerUrl: input.bannerUrl,
      },
    });
    await this.images.releaseIfReplaced(existing.iconUrl, input.iconUrl, "communities", communityId, "icon");
    await this.images.releaseIfReplaced(existing.bannerUrl, input.bannerUrl, "communities", communityId, "banner");
    return this.get(userId, communityId);
  }

  async remove(userId: string, communityId: string) {
    const access = await this.access.loadCommunity(userId, communityId);
    if (!access.isOwner) throw new ForbiddenException("Only the owner can delete this community");
    const existing = await this.prisma.community.findUnique({ where: { id: communityId } });
    await this.prisma.community.delete({ where: { id: communityId } });
    if (existing) {
      await this.images.discardIfStored(existing.iconUrl, "communities", communityId, "icon");
      await this.images.discardIfStored(existing.bannerUrl, "communities", communityId, "banner");
    }
    return { ok: true as const };
  }

  async joinPublic(userId: string, communityId: string): Promise<CommunityDetail> {
    const community = await this.prisma.community.findUnique({ where: { id: communityId } });
    if (!community) throw new NotFoundException("Community not found");
    if (community.visibility !== "public") {
      throw new ForbiddenException("This community is private. Use an invite link.");
    }
    await this.moderation.assertCanJoin(userId, communityId);
    await this.prisma.communityMember.upsert({
      where: { communityId_userId: { communityId, userId } },
      create: { communityId, userId },
      update: {},
    });
    return this.get(userId, communityId);
  }

  async joinInvite(userId: string, code: string): Promise<CommunityDetail> {
    const invite = await this.prisma.invite.findUnique({ where: { code } });
    if (!invite || invite.revokedAt) throw new NotFoundException("Invite not found");
    if (invite.expiresAt && invite.expiresAt.getTime() <= Date.now()) {
      throw new ForbiddenException("Invite expired");
    }
    if (invite.maxUses != null && invite.useCount >= invite.maxUses) {
      throw new ForbiddenException("Invite has no uses left");
    }
    await this.moderation.assertCanJoin(userId, invite.communityId);
    const existing = await this.prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId: invite.communityId, userId } },
    });
    if (!existing) {
      await this.prisma.$transaction(async (tx) => {
        const live = await tx.invite.findUnique({ where: { id: invite.id } });
        if (!live || live.revokedAt) throw new NotFoundException("Invite not found");
        if (live.expiresAt && live.expiresAt.getTime() <= Date.now()) {
          throw new ForbiddenException("Invite expired");
        }
        if (live.maxUses != null) {
          const claimed = await tx.invite.updateMany({
            where: { id: live.id, revokedAt: null, useCount: { lt: live.maxUses } },
            data: { useCount: { increment: 1 } },
          });
          if (claimed.count !== 1) throw new ForbiddenException("Invite has no uses left");
        } else {
          await tx.invite.update({ where: { id: live.id }, data: { useCount: { increment: 1 } } });
        }
        await tx.communityMember.create({ data: { communityId: live.communityId, userId } });
      });
    }
    return this.get(userId, invite.communityId);
  }

  async leave(userId: string, communityId: string) {
    const access = await this.access.loadCommunity(userId, communityId);
    if (access.isOwner) {
      throw new ConflictException("The owner cannot leave. Delete the community instead.");
    }
    await this.prisma.$transaction([
      this.prisma.roleAssignment.deleteMany({ where: { communityId, userId } }),
      this.prisma.communityMember.delete({ where: { communityId_userId: { communityId, userId } } }),
    ]);
    this.sockets.leaveCommunity(userId, communityId);
    return { ok: true as const };
  }

  async members(userId: string, communityId: string): Promise<{ members: MemberSummary[] }> {
    await this.access.loadCommunity(userId, communityId);
    const [community, rows, assignments, timeouts] = await Promise.all([
      this.prisma.community.findUnique({ where: { id: communityId }, select: { ownerId: true } }),
      this.prisma.communityMember.findMany({
        where: { communityId },
        include: { user: true },
        orderBy: { joinedAt: "asc" },
      }),
      this.prisma.roleAssignment.findMany({ where: { communityId }, select: { userId: true, roleId: true } }),
      this.prisma.memberTimeout.findMany({
        where: { communityId, until: { gt: new Date() } },
        select: { userId: true, until: true },
      }),
    ]);
    if (!community) throw new NotFoundException("Community not found");
    const profiles = await this.users.profilesFor(rows.map((row) => row.user));
    const timeoutUntil = new Map(timeouts.map((row) => [row.userId, row.until.toISOString()]));
    return {
      members: rows.flatMap((row) => {
        const profile = profiles.get(row.userId);
        if (!profile) return [];
        return [
          {
            user: profile,
            roleIds: assignments.filter((assignment) => assignment.userId === row.userId).map((assignment) => assignment.roleId),
            owner: community.ownerId === row.userId,
            timeoutUntil: timeoutUntil.get(row.userId) ?? null,
          },
        ];
      }),
    };
  }

  async createCategory(userId: string, communityId: string, name: string) {
    await this.access.assertCommunity(userId, communityId, Permission.ManageChannels);
    const last = await this.prisma.category.aggregate({ where: { communityId }, _max: { position: true } });
    const category = await this.prisma.category.create({
      data: { communityId, name, position: (last._max.position ?? -1) + 1 },
    });
    return { id: category.id, name: category.name, position: category.position };
  }

  async updateCategory(userId: string, communityId: string, categoryId: string, name: string) {
    await this.access.assertCommunity(userId, communityId, Permission.ManageChannels);
    const category = await this.requireCategory(communityId, categoryId);
    const updated = await this.prisma.category.update({ where: { id: category.id }, data: { name } });
    return { id: updated.id, name: updated.name, position: updated.position };
  }

  async deleteCategory(userId: string, communityId: string, categoryId: string) {
    await this.access.assertCommunity(userId, communityId, Permission.ManageChannels);
    await this.requireCategory(communityId, categoryId);
    await this.prisma.category.delete({ where: { id: categoryId } });
    return { ok: true as const };
  }

  async createChannel(userId: string, communityId: string, input: CreateChannelInput) {
    const access = await this.access.assertCommunity(userId, communityId, Permission.ManageChannels);
    await this.assertCategory(communityId, input.categoryId);
    const last = await this.prisma.channel.aggregate({ where: { communityId }, _max: { position: true } });
    const channel = await this.prisma.$transaction(async (tx) => {
      const created = await tx.channel.create({
        data: {
          communityId,
          categoryId: input.categoryId ?? null,
          name: input.name,
          topic: input.topic ?? "",
          type: input.type ?? "text",
          position: (last._max.position ?? -1) + 1,
        },
      });
      const conversation = await tx.conversation.create({ data: { kind: "channel", channelId: created.id } });
      if (input.private && access.defaultRoleId) {
        await tx.channelOverride.create({
          data: {
            channelId: created.id,
            targetType: "role",
            targetId: access.defaultRoleId,
            allow: 0n,
            deny: PRIVATE_DENY,
          },
        });
      }
      return { id: created.id, conversationId: conversation.id, type: input.type ?? "text" };
    });
    return channel;
  }

  async updateChannel(userId: string, communityId: string, channelId: string, input: UpdateChannelInput) {
    const access = await this.access.assertCommunity(userId, communityId, Permission.ManageChannels);
    const channel = await this.requireChannel(communityId, channelId);
    if (input.categoryId) await this.assertCategory(communityId, input.categoryId);
    await this.prisma.channel.update({
      where: { id: channel.id },
      data: {
        name: input.name,
        topic: input.topic,
        categoryId: input.categoryId,
      },
    });
    if (input.private !== undefined && access.defaultRoleId) {
      await this.setPrivate(channel.id, access.defaultRoleId, input.private);
    }
    return { ok: true as const };
  }

  async deleteChannel(userId: string, communityId: string, channelId: string) {
    await this.access.assertCommunity(userId, communityId, Permission.ManageChannels);
    await this.requireChannel(communityId, channelId);
    await this.prisma.channel.delete({ where: { id: channelId } });
    return { ok: true as const };
  }

  async replaceOverrides(userId: string, communityId: string, channelId: string, input: ReplaceOverridesInput) {
    const access = await this.access.assertCommunity(userId, communityId, Permission.ManageChannels);
    await this.requireChannel(communityId, channelId);
    for (const override of input.overrides) {
      assertGrant(access, permissionsFromNames(override.allow));
      if (override.targetType === "role") {
        const role = await this.prisma.role.findFirst({ where: { id: override.targetId, communityId } });
        if (!role) throw new BadRequestException("Role not found in this community");
      } else {
        const member = await this.prisma.communityMember.findUnique({
          where: { communityId_userId: { communityId, userId: override.targetId } },
        });
        if (!member) throw new BadRequestException("Member not found in this community");
      }
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.channelOverride.deleteMany({ where: { channelId } });
      if (input.overrides.length > 0) {
        await tx.channelOverride.createMany({
          data: input.overrides.map((override) => ({
            channelId,
            targetType: override.targetType,
            targetId: override.targetId,
            allow: permissionsFromNames(override.allow),
            deny: permissionsFromNames(override.deny),
          })),
        });
      }
    });
    return { ok: true as const };
  }

  async createInvite(userId: string, communityId: string, input: CreateInviteInput): Promise<InviteSummary> {
    await this.access.assertCommunity(userId, communityId, Permission.CreateInvite);
    const invite = await this.prisma.invite.create({
      data: {
        code: randomBytes(9).toString("base64url"),
        communityId,
        inviterId: userId,
        maxUses: input.maxUses ?? null,
        expiresAt: input.expiresInSeconds ? new Date(Date.now() + input.expiresInSeconds * 1000) : null,
      },
    });
    return toInvite(invite);
  }

  async listInvites(userId: string, communityId: string): Promise<{ invites: InviteSummary[] }> {
    await this.access.assertCommunity(userId, communityId, Permission.CreateInvite);
    const invites = await this.prisma.invite.findMany({
      where: { communityId, revokedAt: null },
      orderBy: { createdAt: "desc" },
    });
    return { invites: invites.map(toInvite) };
  }

  async revokeInvite(userId: string, communityId: string, inviteId: string) {
    await this.access.assertCommunity(userId, communityId, Permission.CreateInvite);
    const invite = await this.prisma.invite.findFirst({ where: { id: inviteId, communityId } });
    if (!invite) throw new NotFoundException("Invite not found");
    await this.prisma.invite.update({ where: { id: invite.id }, data: { revokedAt: new Date() } });
    return { ok: true as const };
  }

  async listRoles(userId: string, communityId: string): Promise<{ roles: RoleSummary[] }> {
    await this.access.loadCommunity(userId, communityId);
    const roles = await this.prisma.role.findMany({ where: { communityId }, orderBy: { position: "asc" } });
    return { roles: roles.map(toRole) };
  }

  async createRole(userId: string, communityId: string, input: RoleBodyInput): Promise<RoleSummary> {
    const access = await this.access.assertCommunity(userId, communityId, Permission.ManageRoles);
    const allow = permissionsFromNames(input.allow);
    assertGrant(access, allow);
    const last = await this.prisma.role.aggregate({ where: { communityId }, _max: { position: true } });
    const role = await this.prisma.role.create({
      data: {
        communityId,
        name: input.name,
        color: input.color ?? null,
        position: (last._max.position ?? 0) + 1,
        allow,
        deny: permissionsFromNames(input.deny),
        isDefault: false,
      },
    });
    return toRole(role);
  }

  async updateRole(userId: string, communityId: string, roleId: string, input: UpdateRoleInput): Promise<RoleSummary> {
    const access = await this.access.assertCommunity(userId, communityId, Permission.ManageRoles);
    const role = await this.requireRole(communityId, roleId);
    if (input.allow) assertGrant(access, permissionsFromNames(input.allow));
    const updated = await this.prisma.role.update({
      where: { id: role.id },
      data: {
        name: input.name,
        color: input.color,
        allow: input.allow ? permissionsFromNames(input.allow) : undefined,
        deny: input.deny ? permissionsFromNames(input.deny) : undefined,
      },
    });
    return toRole(updated);
  }

  async deleteRole(userId: string, communityId: string, roleId: string) {
    await this.access.assertCommunity(userId, communityId, Permission.ManageRoles);
    const role = await this.requireRole(communityId, roleId);
    if (role.isDefault) throw new BadRequestException("The default member role cannot be deleted");
    await this.prisma.role.delete({ where: { id: role.id } });
    return { ok: true as const };
  }

  async assignRoles(userId: string, communityId: string, targetUserId: string, input: AssignRolesInput) {
    const access = await this.access.assertCommunity(userId, communityId, Permission.ManageRoles);
    const member = await this.prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId, userId: targetUserId } },
    });
    if (!member) throw new NotFoundException("Member not found");
    const roles = await this.prisma.role.findMany({
      where: { communityId, id: { in: input.roleIds }, isDefault: false },
    });
    if (roles.length !== new Set(input.roleIds).size) {
      throw new BadRequestException("One or more roles are not assignable in this community");
    }
    for (const role of roles) {
      assertGrant(access, role.allow);
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.roleAssignment.deleteMany({ where: { communityId, userId: targetUserId } });
      if (roles.length > 0) {
        await tx.roleAssignment.createMany({
          data: roles.map((role) => ({ roleId: role.id, userId: targetUserId, communityId })),
        });
      }
    });
    return { ok: true as const };
  }

  private async setPrivate(channelId: string, defaultRoleId: string, isPrivate: boolean) {
    const existing = await this.prisma.channelOverride.findUnique({
      where: { channelId_targetType_targetId: { channelId, targetType: "role", targetId: defaultRoleId } },
    });
    if (isPrivate) {
      const deny = (existing?.deny ?? 0n) | PRIVATE_DENY;
      const allow = (existing?.allow ?? 0n) & ~PRIVATE_DENY;
      await this.prisma.channelOverride.upsert({
        where: { channelId_targetType_targetId: { channelId, targetType: "role", targetId: defaultRoleId } },
        create: { channelId, targetType: "role", targetId: defaultRoleId, allow, deny },
        update: { allow, deny },
      });
      return;
    }
    if (!existing) return;
    const deny = existing.deny & ~PRIVATE_DENY;
    if (deny === 0n && existing.allow === 0n) {
      await this.prisma.channelOverride.delete({ where: { id: existing.id } });
      return;
    }
    await this.prisma.channelOverride.update({ where: { id: existing.id }, data: { deny } });
  }

  private async assertCategory(communityId: string, categoryId: string | null | undefined) {
    if (!categoryId) return;
    await this.requireCategory(communityId, categoryId);
  }

  private async requireCategory(communityId: string, categoryId: string) {
    const category = await this.prisma.category.findFirst({ where: { id: categoryId, communityId } });
    if (!category) throw new NotFoundException("Category not found");
    return category;
  }

  private async requireChannel(communityId: string, channelId: string) {
    const channel = await this.prisma.channel.findFirst({ where: { id: channelId, communityId } });
    if (!channel) throw new NotFoundException("Channel not found");
    return channel;
  }

  private async requireRole(communityId: string, roleId: string) {
    const role = await this.prisma.role.findFirst({ where: { id: roleId, communityId } });
    if (!role) throw new NotFoundException("Role not found");
    return role;
  }
}

function assertGrant(access: CommunityAccess, allow: bigint) {
  if (access.isOwner) return;
  if ((allow & Permission.Administrator) !== 0n) {
    throw new ForbiddenException("Only the owner can grant administrator");
  }
  if ((allow & access.permissions) !== allow) {
    throw new ForbiddenException("You cannot grant a permission you do not have");
  }
}

function toSummary(community: Community, memberCount?: number): CommunitySummary {
  return {
    id: community.id,
    name: community.name,
    description: community.description,
    iconUrl: community.iconUrl,
    bannerUrl: community.bannerUrl,
    visibility: community.visibility,
    ownerId: community.ownerId,
    createdAt: community.createdAt.toISOString(),
    ...(memberCount !== undefined ? { memberCount } : {}),
  };
}

function toInvite(invite: {
  id: string;
  code: string;
  communityId: string;
  revokedAt: Date | null;
  expiresAt: Date | null;
  maxUses: number | null;
  useCount: number;
  createdAt: Date;
}): InviteSummary {
  return {
    id: invite.id,
    code: invite.code,
    communityId: invite.communityId,
    revokedAt: invite.revokedAt?.toISOString() ?? null,
    expiresAt: invite.expiresAt?.toISOString() ?? null,
    maxUses: invite.maxUses,
    useCount: invite.useCount,
    createdAt: invite.createdAt.toISOString(),
  };
}

function toRole(role: {
  id: string;
  communityId: string;
  name: string;
  color: string | null;
  position: number;
  isDefault: boolean;
  allow: bigint;
  deny: bigint;
}): RoleSummary {
  return {
    id: role.id,
    communityId: role.communityId,
    name: role.name,
    color: role.color,
    position: role.position,
    isDefault: role.isDefault,
    allow: permissionNamesFromBits(role.allow),
    deny: permissionNamesFromBits(role.deny),
  };
}

function toOverride(override: ChannelOverride) {
  return {
    targetType: override.targetType,
    targetId: override.targetId,
    allow: override.allow,
    deny: override.deny,
  };
}

function isRestricted(overrides: ChannelOverride[], defaultRoleId: string | null): boolean {
  if (!defaultRoleId) return false;
  return overrides.some(
    (override) =>
      override.targetType === "role" &&
      override.targetId === defaultRoleId &&
      (override.deny & Permission.ViewChannel) === Permission.ViewChannel,
  );
}
