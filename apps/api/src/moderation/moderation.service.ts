import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Permission } from "@7chat/permissions";
import type {
  AppealView,
  AuditAction,
  AuditEventView,
  BanView,
  KeywordView,
  ReportView,
  WarningView,
} from "@7chat/types";
import type {
  AppealBodyInput,
  BanMemberInput,
  CreateReportInput,
  KickMemberInput,
  KeywordInput,
  SlowModeInput,
  TimeoutMemberInput,
  UnbanMemberInput,
  WarnMemberInput,
} from "@7chat/validation";
import { Prisma } from "@prisma/client";
import type { ConversationAccess } from "../access/access.service";
import { AccessService } from "../access/access.service";
import { PrismaService } from "../prisma/prisma.service";
import { SocketSessionRegistry } from "../realtime/socket-session.registry";
import { excerptForAudit, keywordHit, normalizeKeyword } from "./keywords";

const TIMEOUT_MAX_MS = 28 * 24 * 60 * 60 * 1000;
type Writer = Prisma.TransactionClient | PrismaService;

@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly sockets: SocketSessionRegistry,
  ) {}

  async warningsFor(userId: string): Promise<{ warnings: WarningView[] }> {
    const rows = await this.prisma.memberWarning.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        community: { select: { name: true } },
        user: { select: { username: true } },
        actor: { select: { username: true } },
      },
    });
    return {
      warnings: rows.map((row) => ({
        id: row.id,
        communityId: row.communityId,
        communityName: row.community.name,
        userId: row.userId,
        username: row.user.username,
        actorId: row.actorId,
        actorUsername: row.actor.username,
        reason: row.reason,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  async bansFor(userId: string): Promise<{ bans: BanView[] }> {
    const rows = await this.prisma.communityBan.findMany({
      where: { userId, revokedAt: null },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        community: { select: { name: true } },
        user: { select: { username: true } },
        appeal: true,
      },
    });
    return { bans: rows.map(toBan) };
  }

  async warn(actorId: string, communityId: string, input: WarnMemberInput): Promise<WarningView> {
    const target = await this.prepare(actorId, communityId, input.userId, true);
    const created = await this.prisma.$transaction(async (tx) => {
      const warning = await tx.memberWarning.create({
        data: {
          communityId,
          userId: input.userId,
          actorId,
          reason: input.reason,
        },
      });
      await this.record(tx, {
        communityId,
        actorId,
        action: "member_warn",
        targetUserId: input.userId,
        summary: `Warned ${target.username}: ${input.reason}`,
      });
      return warning;
    });
    const page = await this.warningsFor(input.userId);
    const view = page.warnings.find((warning) => warning.id === created.id);
    if (!view) throw new NotFoundException("Warning not found");
    return view;
  }

  async timeout(actorId: string, communityId: string, input: TimeoutMemberInput): Promise<{ until: string }> {
    const target = await this.prepare(actorId, communityId, input.userId, true);
    const until = new Date(input.until);
    const now = Date.now();
    if (Number.isNaN(until.getTime()) || until.getTime() <= now) {
      throw new BadRequestException("Timeout must be in the future");
    }
    if (until.getTime() > now + TIMEOUT_MAX_MS) {
      throw new BadRequestException("Timeout cannot be longer than 28 days");
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.memberTimeout.upsert({
        where: { communityId_userId: { communityId, userId: input.userId } },
        create: { communityId, userId: input.userId, actorId, until, reason: input.reason },
        update: { actorId, until, reason: input.reason },
      });
      await this.record(tx, {
        communityId,
        actorId,
        action: "member_timeout",
        targetUserId: input.userId,
        summary: `Timed out ${target.username} until ${until.toISOString()}: ${input.reason}`,
      });
    });
    return { until: until.toISOString() };
  }

  async kick(actorId: string, communityId: string, input: KickMemberInput): Promise<{ ok: true }> {
    const target = await this.prepare(actorId, communityId, input.userId, true);
    await this.prisma.$transaction(async (tx) => {
      await this.removeMembership(tx, communityId, input.userId);
      await this.record(tx, {
        communityId,
        actorId,
        action: "member_kick",
        targetUserId: input.userId,
        summary: `Kicked ${target.username}: ${input.reason}`,
      });
    });
    this.sockets.leaveCommunity(input.userId, communityId);
    return { ok: true };
  }

  async ban(actorId: string, communityId: string, input: BanMemberInput): Promise<{ id: string }> {
    const target = await this.prepare(actorId, communityId, input.userId, false);
    try {
      const ban = await this.prisma.$transaction(async (tx) => {
        const created = await tx.communityBan.create({
          data: { communityId, userId: input.userId, actorId, reason: input.reason },
        });
        await this.removeMembership(tx, communityId, input.userId);
        await this.record(tx, {
          communityId,
          actorId,
          action: "member_ban",
          targetUserId: input.userId,
          summary: `Banned ${target.username}: ${input.reason}`,
        });
        return created;
      });
      this.sockets.leaveCommunity(input.userId, communityId);
      return { id: ban.id };
    } catch (error) {
      if (isUnique(error)) throw new ConflictException("That person is already banned");
      throw error;
    }
  }

  async unban(actorId: string, communityId: string, input: UnbanMemberInput): Promise<{ ok: true }> {
    await this.access.assertCommunity(actorId, communityId, Permission.ModerateMembers);
    const ban = await this.activeBan(communityId, input.userId);
    const user = await this.prisma.user.findUnique({ where: { id: input.userId }, select: { username: true } });
    if (!user) throw new NotFoundException("User not found");
    await this.prisma.$transaction(async (tx) => {
      await tx.communityBan.update({
        where: { id: ban.id },
        data: { revokedAt: new Date(), revokedById: actorId },
      });
      await this.record(tx, {
        communityId,
        actorId,
        action: "member_unban",
        targetUserId: input.userId,
        summary: `Unbanned ${user.username}${input.reason ? `: ${input.reason}` : ""}`,
      });
    });
    return { ok: true };
  }

  async submitAppeal(userId: string, communityId: string, input: AppealBodyInput): Promise<AppealView> {
    const ban = await this.prisma.communityBan.findFirst({
      where: { communityId, userId, revokedAt: null },
      include: { appeal: true, user: { select: { username: true } } },
    });
    if (!ban) throw new ForbiddenException("You are not banned from this community");
    if (ban.appeal) throw new ConflictException("This ban already has an appeal");
    const appeal = await this.prisma.$transaction(async (tx) => {
      const created = await tx.banAppeal.create({
        data: { banId: ban.id, communityId, userId, body: input.body, status: "open" },
      });
      await this.record(tx, {
        communityId,
        actorId: userId,
        action: "ban_appeal_submit",
        targetUserId: userId,
        summary: `${ban.user.username} submitted a ban appeal`,
      });
      return created;
    });
    return {
      id: appeal.id,
      banId: appeal.banId,
      communityId,
      userId,
      username: ban.user.username,
      body: appeal.body,
      status: "open",
      createdAt: appeal.createdAt.toISOString(),
      decidedAt: null,
    };
  }

  async listAppeals(actorId: string, communityId: string): Promise<{ appeals: AppealView[] }> {
    await this.access.assertCommunity(actorId, communityId, Permission.ModerateMembers);
    const rows = await this.prisma.banAppeal.findMany({
      where: { communityId },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { user: { select: { username: true } } },
    });
    return { appeals: rows.map(toAppeal) };
  }

  async decideAppeal(
    actorId: string,
    communityId: string,
    appealId: string,
    decision: "accepted" | "denied",
  ): Promise<AppealView> {
    await this.access.assertCommunity(actorId, communityId, Permission.ModerateMembers);
    const appeal = await this.prisma.banAppeal.findFirst({
      where: { id: appealId, communityId },
      include: { user: { select: { username: true } }, ban: true },
    });
    if (!appeal) throw new NotFoundException("Appeal not found");
    if (appeal.status !== "open") throw new ConflictException("This appeal is already decided");
    if (appeal.userId === actorId) throw new ForbiddenException("You cannot decide your own appeal");
    const decidedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.banAppeal.update({
        where: { id: appeal.id },
        data: { status: decision, reviewerId: actorId, decidedAt },
      });
      if (decision === "accepted" && appeal.ban.revokedAt == null) {
        await tx.communityBan.update({
          where: { id: appeal.banId },
          data: { revokedAt: decidedAt, revokedById: actorId },
        });
      }
      await this.record(tx, {
        communityId,
        actorId,
        action: decision === "accepted" ? "ban_appeal_accept" : "ban_appeal_deny",
        targetUserId: appeal.userId,
        summary:
          decision === "accepted"
            ? `Accepted ${appeal.user.username}'s appeal and lifted the ban`
            : `Denied ${appeal.user.username}'s appeal`,
      });
    });
    return {
      id: appeal.id,
      banId: appeal.banId,
      communityId,
      userId: appeal.userId,
      username: appeal.user.username,
      body: appeal.body,
      status: decision,
      createdAt: appeal.createdAt.toISOString(),
      decidedAt: decidedAt.toISOString(),
    };
  }

  async setSlowMode(
    actorId: string,
    communityId: string,
    channelId: string,
    input: SlowModeInput,
  ): Promise<{ seconds: number }> {
    await this.access.assertCommunity(actorId, communityId, Permission.ModerateMembers);
    const channel = await this.prisma.channel.findFirst({ where: { id: channelId, communityId } });
    if (!channel) throw new NotFoundException("Channel not found");
    if (channel.type !== "text") throw new BadRequestException("Slow mode applies to text channels");
    await this.prisma.$transaction(async (tx) => {
      await tx.channel.update({ where: { id: channel.id }, data: { slowModeSeconds: input.seconds } });
      await this.record(tx, {
        communityId,
        actorId,
        action: "slow_mode_update",
        channelId: channel.id,
        summary: `Set slow mode on #${channel.name} to ${input.seconds} seconds`,
      });
    });
    return { seconds: input.seconds };
  }

  async keywords(actorId: string, communityId: string): Promise<{ keywords: KeywordView[] }> {
    await this.access.assertCommunity(actorId, communityId, Permission.ModerateMembers);
    return { keywords: await this.keywordRows(communityId) };
  }

  async addKeyword(actorId: string, communityId: string, input: KeywordInput): Promise<KeywordView> {
    await this.access.assertCommunity(actorId, communityId, Permission.ModerateMembers);
    const phrase = normalizeKeyword(input.phrase);
    if (phrase.length < 2) throw new BadRequestException("Keyword is too short");
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const row = await tx.keywordRule.create({
          data: { communityId, phrase, createdById: actorId },
        });
        await this.record(tx, {
          communityId,
          actorId,
          action: "keyword_add",
          summary: `Added keyword "${phrase}"`,
        });
        return row;
      });
      return {
        id: created.id,
        communityId,
        phrase: created.phrase,
        createdAt: created.createdAt.toISOString(),
      };
    } catch (error) {
      if (isUnique(error)) throw new ConflictException("That keyword is already on the list");
      throw error;
    }
  }

  async removeKeyword(actorId: string, communityId: string, keywordId: string): Promise<{ ok: true }> {
    await this.access.assertCommunity(actorId, communityId, Permission.ModerateMembers);
    const row = await this.prisma.keywordRule.findFirst({ where: { id: keywordId, communityId } });
    if (!row) throw new NotFoundException("Keyword not found");
    await this.prisma.$transaction(async (tx) => {
      await tx.keywordRule.delete({ where: { id: row.id } });
      await this.record(tx, {
        communityId,
        actorId,
        action: "keyword_remove",
        summary: `Removed keyword "${row.phrase}"`,
      });
    });
    return { ok: true };
  }

  async communityAudit(actorId: string, communityId: string): Promise<{ events: AuditEventView[] }> {
    await this.access.assertCommunity(actorId, communityId, Permission.ViewAuditLog);
    const rows = await this.prisma.auditEvent.findMany({
      where: { communityId },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: auditInclude,
    });
    return { events: rows.map(toAudit) };
  }

  async staffAudit(): Promise<{ events: AuditEventView[] }> {
    const rows = await this.prisma.auditEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: auditInclude,
    });
    return { events: rows.map(toAudit) };
  }

  async createReport(reporterId: string, input: CreateReportInput): Promise<ReportView> {
    if (input.targetType === "message") return this.reportMessage(reporterId, input.messageId, input.reason);
    return this.reportUser(reporterId, input.userId, input.reason, input.communityId);
  }

  async staffReports(): Promise<{ reports: ReportView[] }> {
    const rows = await this.prisma.moderationReport.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: reportInclude,
    });
    return { reports: rows.map(toReport) };
  }

  async reviewReport(staffId: string, reportId: string): Promise<ReportView> {
    const report = await this.prisma.moderationReport.findUnique({
      where: { id: reportId },
      include: reportInclude,
    });
    if (!report) throw new NotFoundException("Report not found");
    if (report.status === "reviewed") return toReport(report);
    const reviewedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.moderationReport.update({
        where: { id: report.id },
        data: { status: "reviewed", reviewedById: staffId, reviewedAt },
      });
      await this.record(tx, {
        communityId: report.communityId,
        actorId: staffId,
        action: "report_review",
        targetUserId: report.targetUserId,
        messageId: report.messageId,
        summary: "Marked a report reviewed",
      });
    });
    const updated = await this.prisma.moderationReport.findUnique({ where: { id: report.id }, include: reportInclude });
    if (!updated) throw new NotFoundException("Report not found");
    return toReport(updated);
  }

  async assertCanJoin(userId: string, communityId: string): Promise<void> {
    const ban = await this.prisma.communityBan.findFirst({
      where: { communityId, userId, revokedAt: null },
      select: { id: true },
    });
    if (!ban) return;
    await this.record(this.prisma, {
      communityId,
      actorId: userId,
      action: "ban_rejoin_blocked",
      targetUserId: userId,
      summary: "Blocked a rejoin while a ban is active",
    });
    throw new ForbiddenException("You are banned from this community");
  }

  /** Keyword list only. Incoming webhooks use this so a post is not the creator's slow-mode or timeout bucket. */
  async assertContent(actorId: string, communityId: string, channelId: string | null, content: string): Promise<void> {
    await this.assertKeywords(actorId, communityId, channelId, content);
  }

  async assertCanSend(userId: string, access: ConversationAccess, content: string): Promise<void> {
    if (!access.communityId) return;
    await this.assertNotTimedOut(userId, access.communityId);
    if (access.channelType === "text" && access.channelId) {
      await this.assertSlowMode(userId, access.communityId, access.channelId, access.conversationId);
    }
    await this.assertKeywords(userId, access.communityId, access.channelId, content);
  }

  async assertCanEdit(userId: string, access: ConversationAccess, content: string): Promise<void> {
    if (!access.communityId) return;
    await this.assertNotTimedOut(userId, access.communityId);
    await this.assertKeywords(userId, access.communityId, access.channelId, content);
  }

  async assertForumPost(userId: string, communityId: string, channelId: string, content: string): Promise<void> {
    await this.assertNotTimedOut(userId, communityId);
    await this.assertKeywords(userId, communityId, channelId, content);
  }

  private async assertNotTimedOut(userId: string, communityId: string): Promise<void> {
    const row = await this.prisma.memberTimeout.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    if (row && row.until.getTime() > Date.now()) {
      throw new ForbiddenException(`You are timed out until ${row.until.toISOString()}`);
    }
  }

  private async assertSlowMode(
    userId: string,
    communityId: string,
    channelId: string,
    conversationId: string,
  ): Promise<void> {
    const channel = await this.prisma.channel.findFirst({
      where: { id: channelId, communityId },
      select: { slowModeSeconds: true, type: true },
    });
    if (!channel || channel.type !== "text" || channel.slowModeSeconds <= 0) return;
    const last = await this.prisma.message.findFirst({
      where: { conversationId, authorId: userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { createdAt: true },
    });
    if (!last) return;
    const elapsed = (Date.now() - last.createdAt.getTime()) / 1000;
    if (elapsed < channel.slowModeSeconds) {
      throw new HttpException(
        { message: "Slow mode is active on this channel", error: "Too Many Requests" },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async assertKeywords(
    userId: string,
    communityId: string,
    channelId: string | null,
    content: string,
  ): Promise<void> {
    const text = content.trim();
    if (!text) return;
    const rules = await this.prisma.keywordRule.findMany({
      where: { communityId },
      select: { phrase: true },
    });
    const hit = keywordHit(text, rules.map((rule) => rule.phrase));
    if (!hit) return;
    await this.record(this.prisma, {
      communityId,
      actorId: userId,
      action: "keyword_block",
      targetUserId: userId,
      channelId,
      summary: `Blocked a message matching "${hit}". Excerpt: ${excerptForAudit(text)}`,
    });
    throw new BadRequestException("This message was blocked by a community keyword");
  }

  private async prepare(actorId: string, communityId: string, targetUserId: string, mustBeMember: boolean) {
    const access = await this.access.assertCommunity(actorId, communityId, Permission.ModerateMembers);
    if (actorId === targetUserId) throw new ForbiddenException("You cannot moderate yourself");
    const community = await this.prisma.community.findUnique({
      where: { id: communityId },
      select: { ownerId: true },
    });
    if (!community) throw new NotFoundException("Community not found");
    if (community.ownerId === targetUserId && !access.isOwner) {
      throw new ForbiddenException("The owner cannot be kicked, banned, or otherwise moderated by another member");
    }
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, username: true },
    });
    if (!user) throw new NotFoundException("User not found");
    if (mustBeMember) {
      const member = await this.prisma.communityMember.findUnique({
        where: { communityId_userId: { communityId, userId: targetUserId } },
      });
      if (!member) throw new NotFoundException("Member not found");
    }
    return user;
  }

  private async activeBan(communityId: string, userId: string) {
    const ban = await this.prisma.communityBan.findFirst({
      where: { communityId, userId, revokedAt: null },
    });
    if (!ban) throw new NotFoundException("That person is not banned");
    return ban;
  }

  private async removeMembership(tx: Prisma.TransactionClient, communityId: string, userId: string) {
    await tx.roleAssignment.deleteMany({ where: { communityId, userId } });
    await tx.communityMember.deleteMany({ where: { communityId, userId } });
  }

  private async keywordRows(communityId: string): Promise<KeywordView[]> {
    const rows = await this.prisma.keywordRule.findMany({
      where: { communityId },
      orderBy: { phrase: "asc" },
    });
    return rows.map((row) => ({
      id: row.id,
      communityId,
      phrase: row.phrase,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  private async reportMessage(reporterId: string, messageId: string, reason: string): Promise<ReportView> {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: { id: true, authorId: true, conversationId: true, deletedAt: true, content: true },
    });
    if (!message || message.deletedAt) throw new NotFoundException("Message not found");
    if (message.authorId === reporterId) throw new BadRequestException("You cannot report your own message");
    await this.access.assertConversation(reporterId, message.conversationId, "read");
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: message.conversationId },
      select: { channel: { select: { communityId: true } }, parentMessageId: true },
    });
    let communityId = conversation?.channel?.communityId ?? null;
    if (!communityId && conversation?.parentMessageId) {
      const parent = await this.prisma.message.findUnique({
        where: { id: conversation.parentMessageId },
        select: { conversation: { select: { channel: { select: { communityId: true } } } } },
      });
      communityId = parent?.conversation.channel?.communityId ?? null;
    }
    return this.insertReport({
      reporterId,
      communityId,
      targetType: "message",
      messageId: message.id,
      targetUserId: message.authorId,
      reason,
      summary: "Filed a report on a message",
    });
  }

  private async reportUser(
    reporterId: string,
    userId: string,
    reason: string,
    communityId: string | undefined,
  ): Promise<ReportView> {
    if (reporterId === userId) throw new BadRequestException("You cannot report yourself");
    const target = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!target) throw new NotFoundException("User not found");
    if (communityId) await this.access.loadCommunity(reporterId, communityId);
    return this.insertReport({
      reporterId,
      communityId: communityId ?? null,
      targetType: "user",
      messageId: null,
      targetUserId: userId,
      reason,
      summary: "Filed a report on a user",
    });
  }

  private async insertReport(input: {
    reporterId: string;
    communityId: string | null;
    targetType: "message" | "user";
    messageId: string | null;
    targetUserId: string;
    reason: string;
    summary: string;
  }): Promise<ReportView> {
    const report = await this.prisma.$transaction(async (tx) => {
      const created = await tx.moderationReport.create({
        data: {
          reporterId: input.reporterId,
          communityId: input.communityId,
          targetType: input.targetType,
          messageId: input.messageId,
          targetUserId: input.targetUserId,
          reason: input.reason,
          status: "open",
        },
      });
      await this.record(tx, {
        communityId: input.communityId,
        actorId: input.reporterId,
        action: "report_create",
        targetUserId: input.targetUserId,
        messageId: input.messageId,
        summary: input.summary,
      });
      return created;
    });
    const loaded = await this.prisma.moderationReport.findUnique({ where: { id: report.id }, include: reportInclude });
    if (!loaded) throw new NotFoundException("Report not found");
    return toReport(loaded);
  }

  private async record(
    writer: Writer,
    input: {
      communityId: string | null;
      actorId: string;
      action: AuditAction;
      targetUserId?: string | null;
      channelId?: string | null;
      messageId?: string | null;
      summary: string;
    },
  ) {
    await writer.auditEvent.create({
      data: {
        communityId: input.communityId,
        actorId: input.actorId,
        action: input.action,
        targetUserId: input.targetUserId ?? null,
        channelId: input.channelId ?? null,
        messageId: input.messageId ?? null,
        summary: input.summary.slice(0, 500),
      },
    });
  }
}

const auditInclude = {
  community: { select: { name: true } },
  actor: { select: { username: true } },
  targetUser: { select: { username: true } },
} satisfies Prisma.AuditEventInclude;

const reportInclude = {
  community: { select: { name: true } },
  reporter: { select: { username: true } },
  targetUser: { select: { username: true } },
} satisfies Prisma.ModerationReportInclude;

function toAudit(row: Prisma.AuditEventGetPayload<{ include: typeof auditInclude }>): AuditEventView {
  return {
    id: row.id,
    communityId: row.communityId,
    communityName: row.community?.name ?? null,
    actorId: row.actorId,
    actorUsername: row.actor.username,
    action: row.action as AuditAction,
    targetUserId: row.targetUserId,
    targetUsername: row.targetUser?.username ?? null,
    channelId: row.channelId,
    messageId: row.messageId,
    summary: row.summary,
    createdAt: row.createdAt.toISOString(),
  };
}

function toReport(row: Prisma.ModerationReportGetPayload<{ include: typeof reportInclude }>): ReportView {
  return {
    id: row.id,
    reporterId: row.reporterId,
    reporterUsername: row.reporter.username,
    communityId: row.communityId,
    communityName: row.community?.name ?? null,
    targetType: row.targetType === "user" ? "user" : "message",
    messageId: row.messageId,
    targetUserId: row.targetUserId,
    targetUsername: row.targetUser?.username ?? null,
    reason: row.reason,
    status: row.status === "reviewed" ? "reviewed" : "open",
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
  };
}

function toBan(row: {
  id: string;
  communityId: string;
  userId: string;
  reason: string;
  createdAt: Date;
  community: { name: string };
  user: { username: string };
  appeal: { id: string; status: string; body: string } | null;
}): BanView {
  const status = row.appeal?.status;
  return {
    id: row.id,
    communityId: row.communityId,
    communityName: row.community.name,
    userId: row.userId,
    username: row.user.username,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
    appeal:
      row.appeal && (status === "open" || status === "accepted" || status === "denied")
        ? { id: row.appeal.id, status, body: row.appeal.body }
        : null,
  };
}

function toAppeal(row: {
  id: string;
  banId: string;
  communityId: string;
  userId: string;
  body: string;
  status: string;
  createdAt: Date;
  decidedAt: Date | null;
  user: { username: string };
}): AppealView {
  const status = row.status === "accepted" || row.status === "denied" ? row.status : "open";
  return {
    id: row.id,
    banId: row.banId,
    communityId: row.communityId,
    userId: row.userId,
    username: row.user.username,
    body: row.body,
    status,
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
  };
}

function isUnique(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
