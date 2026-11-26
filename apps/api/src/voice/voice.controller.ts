import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import { channelIdParamSchema, idParamSchema, voiceStateSchema, type VoiceStateInput } from "@7chat/validation";
import { AuthGuard } from "../auth/auth.guard";
import { UserOnlyGuard } from "../auth/user-only.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { VoiceTokenRateLimitGuard } from "./voice-rate-limit.guard";
import { VoiceService } from "./voice.service";

@ApiTags("voice")
@ApiCookieAuth()
@UseGuards(AuthGuard, UserOnlyGuard)
@Controller("channels")
export class ChannelVoiceController {
  constructor(private readonly voice: VoiceService) {}

  @Post(":channelId/voice/token")
  @UseGuards(VoiceTokenRateLimitGuard)
  @ApiOperation({ summary: "Mint a LiveKit token for a voice channel the caller can view" })
  token(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(channelIdParamSchema)) params: { channelId: string },
  ) {
    return this.voice.channelToken(user.id, params.channelId);
  }

  @Get(":channelId/voice")
  @ApiOperation({ summary: "People who joined this voice channel" })
  roster(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(channelIdParamSchema)) params: { channelId: string },
  ) {
    return this.voice.channelRoster(user.id, params.channelId);
  }

  @Post(":channelId/voice/heartbeat")
  @ApiOperation({ summary: "Mark the caller still present in a voice channel" })
  heartbeat(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(channelIdParamSchema)) params: { channelId: string },
  ) {
    return this.voice.channelHeartbeat(user.id, params.channelId);
  }

  @Patch(":channelId/voice/state")
  @ApiOperation({ summary: "Report microphone, deafen, camera, and screen state" })
  state(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(channelIdParamSchema)) params: { channelId: string },
    @Body(new ZodValidationPipe(voiceStateSchema)) body: VoiceStateInput,
  ) {
    return this.voice.channelState(user.id, params.channelId, body);
  }

  @Post(":channelId/voice/leave")
  @ApiOperation({ summary: "Leave a voice channel" })
  leave(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(channelIdParamSchema)) params: { channelId: string },
  ) {
    return this.voice.channelLeave(user.id, params.channelId);
  }
}

@ApiTags("voice")
@ApiCookieAuth()
@UseGuards(AuthGuard, UserOnlyGuard)
@Controller("conversations")
export class CallController {
  constructor(private readonly voice: VoiceService) {}

  @Post(":id/call/token")
  @UseGuards(VoiceTokenRateLimitGuard)
  @ApiOperation({ summary: "Mint a LiveKit token for a direct or group call" })
  token(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.voice.callToken(user.id, params.id);
  }

  @Get(":id/call")
  @ApiOperation({ summary: "People who joined this direct or group call" })
  roster(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.voice.callRoster(user.id, params.id);
  }

  @Post(":id/call/heartbeat")
  @ApiOperation({ summary: "Mark the caller still present in a call" })
  heartbeat(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.voice.callHeartbeat(user.id, params.id);
  }

  @Patch(":id/call/state")
  @ApiOperation({ summary: "Report microphone, deafen, camera, and screen state for a call" })
  state(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(voiceStateSchema)) body: VoiceStateInput,
  ) {
    return this.voice.callState(user.id, params.id, body);
  }

  @Post(":id/call/leave")
  @ApiOperation({ summary: "Leave a direct or group call" })
  leave(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.voice.callLeave(user.id, params.id);
  }
}

@ApiTags("voice")
@ApiCookieAuth()
@UseGuards(AuthGuard, UserOnlyGuard)
@Controller("communities")
export class CommunityVoiceController {
  constructor(private readonly voice: VoiceService) {}

  @Get(":id/voice")
  @ApiOperation({ summary: "Voice-channel rosters the caller is allowed to see" })
  roster(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.voice.communityRoster(user.id, params.id);
  }
}
