import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { ModerationModule } from "../moderation/moderation.module";
import { SocketSessionModule } from "../realtime/socket-session.module";
import { AdminController } from "./admin.controller";
import { AdminService } from "./admin.service";
import { StaffGuard } from "./staff.guard";

@Module({
  imports: [AuthModule, ModerationModule, SocketSessionModule],
  controllers: [AdminController],
  providers: [AdminService, StaffGuard],
})
export class AdminModule {}
