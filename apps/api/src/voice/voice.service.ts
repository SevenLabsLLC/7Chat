import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import { hasPermission, Permission, resolveChannelPermissions, type ChannelOverrideGrant, type RoleGrant } from "@7chat/permissions";
import type { CommunityVoiceRoster, VoiceParticipantView, VoiceRoster, VoiceTokenResponse } from "@7chat/types";
import type { VoiceStateInput } from "@7chat/validation";
import { AccessToken } from "livekit-server-sdk";
import { AccessService } from "../access/access.service";
import { API_ENV } from "../env";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";
import { channelRoomName, conversationRoomName, VOICE_STALE_MS } from "./voice-rooms";

@Injectable()
export class VoiceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly realtime: RealtimeGateway,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async channelToken(userId: string, channelId: string): Promise<VoiceTokenResponse> {
    const loaded = await this.loadVoiceChannel(userId, channelId);
    const room = channelRoomName(channelId);
    await this.prune([room]);
    const minted = await this.mint(loaded.user, room);
    await this.prisma.voiceParticipant.upsert({
      where: { roomName_userId: { roomName: room, userId } },
      create: {
        roomName: room,
        kind: "channel",
        channelId,
        userId,
      },
      update: { seenAt: new Date() },
    });
    await this.notifyChannel(channelId);
    return {
      ...minted,
      room,
      identity: userId,
      displayName: loaded.user.displayName,
      kind: "channel",
      channelId,
      conversationId: null,
    };
  }

  async channelRoster(userId: string, channelId: string): Promise<VoiceRoster> {
    await this.loadVoiceChannel(userId, channelId);
    const room = channelRoomName(channelId);
    const removed = await this.prune([room]);
    if (removed > 0) await this.notifyChannel(channelId);
    const participants = await this.participants(room);
    return { room, kind: "channel", channelId, conversationId: null, participants };
  }

  async channelHeartbeat(userId: string, channelId: string): Promise<{ ok: true }> {
    await this.loadVoiceChannel(userId, channelId);
    await this.touch(channelRoomName(channelId), userId);
    return { ok: true };
  }

  async channelState(userId: string, channelId: string, input: VoiceStateInput): Promise<VoiceRoster> {
    await this.loadVoiceChannel(userId, channelId);
    await this.applyState(channelRoomName(channelId), userId, input);
    await this.notifyChannel(channelId);
    return this.channelRoster(userId, channelId);
  }

  async channelLeave(userId: string, channelId: string): Promise<{ ok: true }> {
    await this.loadVoiceChannel(userId, channelId);
    const removed = await this.prisma.voiceParticipant.deleteMany({
      where: { roomName: channelRoomName(channelId), userId },
    });
    if (removed.count > 0) await this.notifyChannel(channelId);
    return { ok: true };
  }

  async communityRoster(userId: string, communityId: string): Promise<CommunityVoiceRoster> {
    const access = await this.access.loadCommunity(userId, communityId);
    const channels = await this.prisma.channel.findMany({
      where: { communityId, type: "voice" },
      include: { overrides: true },
    });
    const visible = channels.filter((channel) => {
      const permissions = resolveChannelPermissions({
        isOwner: access.isOwner,
        userId,
        roles: access.grants,
        overrides: channel.overrides.map(toOverride),
      });
      return hasPermission(permissions, Permission.ViewChannel);
    });
    const rooms = visible.map((channel) => channelRoomName(channel.id));
    const removed = await this.prune(rooms);
    if (removed > 0) {
      for (const channel of visible) await this.notifyChannel(channel.id);
    }
    const rows = await this.prisma.voiceParticipant.findMany({
      where: { channelId: { in: visible.map((channel) => channel.id) } },
      include: { user: true },
      orderBy: { joinedAt: "asc" },
    });
    return {
      channels: visible.map((channel) => ({
        channelId: channel.id,
        participants: rows.filter((row) => row.channelId === channel.id).map(toParticipant),
      })),
    };
  }

  async callToken(userId: string, conversationId: string): Promise<VoiceTokenResponse> {
    const loaded = await this.loadCall(userId, conversationId);
    const room = conversationRoomName(conversationId);
    await this.prune([room]);
    const minted = await this.mint(loaded.user, room);
    await this.prisma.voiceParticipant.upsert({
      where: { roomName_userId: { roomName: room, userId } },
      create: {
        roomName: room,
        kind: loaded.kind,
        conversationId,
        userId,
      },
      update: { seenAt: new Date() },
    });
    await this.notifyConversation(conversationId, loaded.memberIds);
    return {
      ...minted,
      room,
      identity: userId,
      displayName: loaded.user.displayName,
      kind: loaded.kind,
      channelId: null,
      conversationId,
    };
  }

  async callRoster(userId: string, conversationId: string): Promise<VoiceRoster> {
    const loaded = await this.loadCall(userId, conversationId);
    const room = conversationRoomName(conversationId);
    const removed = await this.prune([room]);
    if (removed > 0) await this.notifyConversation(conversationId, loaded.memberIds);
    const participants = await this.participants(room);
    return { room, kind: loaded.kind, channelId: null, conversationId, participants };
  }

  async callHeartbeat(userId: string, conversationId: string): Promise<{ ok: true }> {
    await this.loadCall(userId, conversationId);
    await this.touch(conversationRoomName(conversationId), userId);
    return { ok: true };
  }

  async callState(userId: string, conversationId: string, input: VoiceStateInput): Promise<VoiceRoster> {
    const loaded = await this.loadCall(userId, conversationId);
    await this.applyState(conversationRoomName(conversationId), userId, input);
    await this.notifyConversation(conversationId, loaded.memberIds);
    return this.callRoster(userId, conversationId);
  }

  async callLeave(userId: string, conversationId: string): Promise<{ ok: true }> {
    const loaded = await this.loadCall(userId, conversationId);
    const removed = await this.prisma.voiceParticipant.deleteMany({
      where: { roomName: conversationRoomName(conversationId), userId },
    });
    if (removed.count > 0) await this.notifyConversation(conversationId, loaded.memberIds);
    return { ok: true };
  }

  private async loadVoiceChannel(userId: string, channelId: string) {
    const channel = await this.prisma.channel.findUnique({ where: { id: channelId } });
    if (!channel) throw new NotFoundException("Channel not found");
    if (channel.type !== "voice") throw new BadRequestException("This channel is not a voice channel");
    await this.access.assertChannel(userId, channelId, Permission.ViewChannel);
    const user = await this.requireUser(userId);
    return { channel, user };
  }

  private async loadCall(userId: string, conversationId: string) {
    const access = await this.access.assertConversation(userId, conversationId, "read");
    if (access.kind !== "dm" && access.kind !== "group") {
      throw new BadRequestException("Calls are for direct messages and group conversations");
    }
    const user = await this.requireUser(userId);
    return { kind: access.kind, memberIds: access.memberIds, user };
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, displayName: true, username: true },
    });
    if (!user) throw new NotFoundException("User not found");
    return user;
  }

  private async mint(user: { id: string; displayName: string; username: string }, room: string) {
    if (!this.env.LIVEKIT_API_KEY || !this.env.LIVEKIT_API_SECRET) {
      throw new ServiceUnavailableException(
        "LiveKit is not configured. Set LIVEKIT_API_KEY and LIVEKIT_API_SECRET on the API.",
      );
    }
    const ttl = this.env.LIVEKIT_TOKEN_TTL_SECONDS;
    const access = new AccessToken(this.env.LIVEKIT_API_KEY, this.env.LIVEKIT_API_SECRET, {
      identity: user.id,
      name: user.displayName,
      ttl,
      metadata: JSON.stringify({ username: user.username }),
    });
    access.addGrant({
      roomJoin: true,
      room,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
    });
    const token = await access.toJwt();
    return {
      url: this.env.LIVEKIT_URL,
      token,
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
    };
  }

  private async touch(roomName: string, userId: string): Promise<void> {
    const updated = await this.prisma.voiceParticipant.updateMany({
      where: { roomName, userId },
      data: { seenAt: new Date() },
    });
    if (updated.count === 0) throw new NotFoundException("Join the room before checking in");
  }

  private async applyState(roomName: string, userId: string, input: VoiceStateInput): Promise<void> {
    const updated = await this.prisma.voiceParticipant.updateMany({
      where: { roomName, userId },
      data: {
        microphone: input.microphone,
        deafened: input.deafened,
        camera: input.camera,
        screen: input.screen,
        seenAt: new Date(),
      },
    });
    if (updated.count === 0) throw new NotFoundException("Join the room before updating voice state");
  }

  private async participants(roomName: string): Promise<VoiceParticipantView[]> {
    const rows = await this.prisma.voiceParticipant.findMany({
      where: { roomName },
      include: { user: true },
      orderBy: { joinedAt: "asc" },
    });
    return rows.map(toParticipant);
  }

  private async prune(roomNames: string[]): Promise<number> {
    if (roomNames.length === 0) return 0;
    const cutoff = new Date(Date.now() - VOICE_STALE_MS);
    const removed = await this.prisma.voiceParticipant.deleteMany({
      where: { roomName: { in: roomNames }, seenAt: { lt: cutoff } },
    });
    return removed.count;
  }

  private async notifyChannel(channelId: string): Promise<void> {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      include: {
        overrides: true,
        community: { include: { members: { select: { userId: true } }, roles: true } },
      },
    });
    if (!channel) return;
    const assignments = await this.prisma.roleAssignment.findMany({
      where: { communityId: channel.communityId },
      select: { userId: true, roleId: true },
    });
    const rolesByUser = new Map<string, Set<string>>();
    for (const row of assignments) {
      const set = rolesByUser.get(row.userId) ?? new Set<string>();
      set.add(row.roleId);
      rolesByUser.set(row.userId, set);
    }
    const overrides: ChannelOverrideGrant[] = channel.overrides.map(toOverride);
    const userIds: string[] = [];
    for (const member of channel.community.members) {
      const assigned = rolesByUser.get(member.userId) ?? new Set<string>();
      const grants: RoleGrant[] = channel.community.roles
        .filter((role) => role.isDefault || assigned.has(role.id))
        .map((role) => ({
          id: role.id,
          allow: role.allow,
          deny: role.deny,
          position: role.position,
          isDefault: role.isDefault,
        }));
      const permissions = resolveChannelPermissions({
        isOwner: channel.community.ownerId === member.userId,
        userId: member.userId,
        roles: grants,
        overrides,
      });
      if (hasPermission(permissions, Permission.ViewChannel)) userIds.push(member.userId);
    }
    this.realtime.voiceChanged(userIds, {
      channelId,
      conversationId: null,
      communityId: channel.communityId,
    });
  }

  private async notifyConversation(conversationId: string, memberIds: string[]): Promise<void> {
    this.realtime.voiceChanged(memberIds, {
      channelId: null,
      conversationId,
      communityId: null,
    });
  }
}

function toOverride(override: { targetType: "role" | "member"; targetId: string; allow: bigint; deny: bigint }): ChannelOverrideGrant {
  return {
    targetType: override.targetType,
    targetId: override.targetId,
    allow: override.allow,
    deny: override.deny,
  };
}

function toParticipant(row: {
  userId: string;
  microphone: boolean;
  deafened: boolean;
  camera: boolean;
  screen: boolean;
  joinedAt: Date;
  user: { displayName: string };
}): VoiceParticipantView {
  return {
    userId: row.userId,
    displayName: row.user.displayName,
    microphone: row.microphone,
    deafened: row.deafened,
    camera: row.camera,
    screen: row.screen,
    joinedAt: row.joinedAt.toISOString(),
  };
}
