import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AuthModule } from "../auth/auth.module";
import { RealtimeModule } from "../realtime/realtime.module";
import { VoiceTokenRateLimitGuard } from "./voice-rate-limit.guard";
import { CallController, ChannelVoiceController, CommunityVoiceController } from "./voice.controller";
import { VoiceService } from "./voice.service";

@Module({
  imports: [AuthModule, AccessModule, RealtimeModule],
  controllers: [ChannelVoiceController, CallController, CommunityVoiceController],
  providers: [VoiceService, VoiceTokenRateLimitGuard],
})
export class VoiceModule {}
