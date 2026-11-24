import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AuthModule } from "../auth/auth.module";
import { PresenceService } from "./presence.service";
import { RealtimeGateway } from "./realtime.gateway";

@Module({
  imports: [AuthModule, AccessModule],
  providers: [PresenceService, RealtimeGateway],
  exports: [PresenceService, RealtimeGateway],
})
export class RealtimeModule {}
