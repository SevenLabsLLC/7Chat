import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import {
  appealBodySchema,
  banMemberSchema,
  idParamSchema,
  keywordSchema,
  kickMemberSchema,
  slowModeSchema,
  timeoutMemberSchema,
  unbanMemberSchema,
  warnMemberSchema,
  type AppealBodyInput,
  type BanMemberInput,
  type KeywordInput,
  type KickMemberInput,
  type SlowModeInput,
  type TimeoutMemberInput,
  type UnbanMemberInput,
  type WarnMemberInput,
} from "@7chat/validation";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard";
import { UserOnlyGuard } from "../auth/user-only.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ModerationRateLimitGuard } from "./moderation-rate-limit.guard";
import { ModerationService } from "./moderation.service";

const channelParams = z.object({
  id: z.string().min(1).max(40),
  channelId: z.string().min(1).max(40),
});
const keywordParams = z.object({
  id: z.string().min(1).max(40),
  keywordId: z.string().min(1).max(40),
});
const appealParams = z.object({
  id: z.string().min(1).max(40),
  appealId: z.string().min(1).max(40),
});

@ApiTags("moderation")
@ApiCookieAuth()
@UseGuards(AuthGuard, UserOnlyGuard)
@Controller()
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get("moderation/warnings")
  @ApiOperation({ summary: "Warnings issued to the signed-in account" })
  myWarnings(@CurrentUser() user: PublicUser) {
    return this.moderation.warningsFor(user.id);
  }

  @Get("moderation/bans")
  @ApiOperation({ summary: "Active community bans for the signed-in account" })
  myBans(@CurrentUser() user: PublicUser) {
    return this.moderation.bansFor(user.id);
  }

  @Post("communities/:id/warnings")
  @HttpCode(201)
  @UseGuards(ModerationRateLimitGuard)
  @ApiOperation({ summary: "Warn a member. Requires ModerateMembers." })
  warn(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(warnMemberSchema)) body: WarnMemberInput,
  ) {
    return this.moderation.warn(user.id, params.id, body);
  }

  @Post("communities/:id/timeouts")
  @HttpCode(200)
  @UseGuards(ModerationRateLimitGuard)
  @ApiOperation({ summary: "Timeout a member until a timestamp. Requires ModerateMembers." })
  timeout(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(timeoutMemberSchema)) body: TimeoutMemberInput,
  ) {
    return this.moderation.timeout(user.id, params.id, body);
  }

  @Post("communities/:id/kicks")
  @HttpCode(200)
  @UseGuards(ModerationRateLimitGuard)
  @ApiOperation({ summary: "Remove a member. They can rejoin with an invite. Requires ModerateMembers." })
  kick(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(kickMemberSchema)) body: KickMemberInput,
  ) {
    return this.moderation.kick(user.id, params.id, body);
  }

  @Post("communities/:id/bans")
  @HttpCode(201)
  @UseGuards(ModerationRateLimitGuard)
  @ApiOperation({ summary: "Ban a person from rejoining. Requires ModerateMembers." })
  ban(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(banMemberSchema)) body: BanMemberInput,
  ) {
    return this.moderation.ban(user.id, params.id, body);
  }

  @Post("communities/:id/unbans")
  @HttpCode(200)
  @UseGuards(ModerationRateLimitGuard)
  @ApiOperation({ summary: "Lift an active ban. Requires ModerateMembers." })
  unban(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(unbanMemberSchema)) body: UnbanMemberInput,
  ) {
    return this.moderation.unban(user.id, params.id, body);
  }

  @Post("communities/:id/appeals")
  @HttpCode(201)
  @UseGuards(ModerationRateLimitGuard)
  @ApiOperation({ summary: "Submit one appeal for the caller's active ban" })
  appeal(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(appealBodySchema)) body: AppealBodyInput,
  ) {
    return this.moderation.submitAppeal(user.id, params.id, body);
  }

  @Get("communities/:id/appeals")
  @ApiOperation({ summary: "List ban appeals. Requires ModerateMembers." })
  appeals(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.moderation.listAppeals(user.id, params.id);
  }

  @Post("communities/:id/appeals/:appealId/accept")
  @HttpCode(200)
  @UseGuards(ModerationRateLimitGuard)
  @ApiOperation({ summary: "Accept an appeal and lift the ban. Requires ModerateMembers." })
  accept(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(appealParams)) params: { id: string; appealId: string },
  ) {
    return this.moderation.decideAppeal(user.id, params.id, params.appealId, "accepted");
  }

  @Post("communities/:id/appeals/:appealId/deny")
  @HttpCode(200)
  @UseGuards(ModerationRateLimitGuard)
  @ApiOperation({ summary: "Deny an appeal. The ban stays. Requires ModerateMembers." })
  deny(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(appealParams)) params: { id: string; appealId: string },
  ) {
    return this.moderation.decideAppeal(user.id, params.id, params.appealId, "denied");
  }

  @Put("communities/:id/channels/:channelId/slow-mode")
  @UseGuards(ModerationRateLimitGuard)
  @ApiOperation({ summary: "Set seconds between messages on a text channel. Requires ModerateMembers." })
  slowMode(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(channelParams)) params: { id: string; channelId: string },
    @Body(new ZodValidationPipe(slowModeSchema)) body: SlowModeInput,
  ) {
    return this.moderation.setSlowMode(user.id, params.id, params.channelId, body);
  }

  @Get("communities/:id/keywords")
  @ApiOperation({ summary: "Community keyword list. Requires ModerateMembers. This is not machine-learning moderation." })
  keywords(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.moderation.keywords(user.id, params.id);
  }

  @Post("communities/:id/keywords")
  @HttpCode(201)
  @UseGuards(ModerationRateLimitGuard)
  addKeyword(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(keywordSchema)) body: KeywordInput,
  ) {
    return this.moderation.addKeyword(user.id, params.id, body);
  }

  @Delete("communities/:id/keywords/:keywordId")
  @UseGuards(ModerationRateLimitGuard)
  removeKeyword(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(keywordParams)) params: { id: string; keywordId: string },
  ) {
    return this.moderation.removeKeyword(user.id, params.id, params.keywordId);
  }

  @Get("communities/:id/audit")
  @ApiOperation({ summary: "Community audit log. Requires ViewAuditLog." })
  audit(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.moderation.communityAudit(user.id, params.id);
  }
}
