import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AuthModule } from "../auth/auth.module";
import { PresenceService } from "./presence.service";
import { RealtimeGateway } from "./realtime.gateway";
import { SocketSessionModule } from "./socket-session.module";

@Module({
  imports: [AuthModule, AccessModule, SocketSessionModule],
  providers: [PresenceService, RealtimeGateway],
  exports: [PresenceService, RealtimeGateway, SocketSessionModule],
})
export class RealtimeModule {}
