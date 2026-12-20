import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AuthModule } from "../auth/auth.module";
import { SocketSessionModule } from "../realtime/socket-session.module";
import { ModerationRateLimitGuard, ReportRateLimitGuard } from "./moderation-rate-limit.guard";
import { ModerationController } from "./moderation.controller";
import { ModerationService } from "./moderation.service";
import { ReportsController } from "./reports.controller";

@Module({
  imports: [AuthModule, AccessModule, SocketSessionModule],
  controllers: [ModerationController, ReportsController],
  providers: [ModerationService, ModerationRateLimitGuard, ReportRateLimitGuard],
  exports: [ModerationService, ModerationRateLimitGuard, ReportRateLimitGuard],
})
export class ModerationModule {}
