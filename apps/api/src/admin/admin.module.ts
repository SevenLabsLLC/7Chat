import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminController } from "./admin.controller";
import { AdminService } from "./admin.service";
import { StaffGuard } from "./staff.guard";

@Module({
  imports: [AuthModule],
  controllers: [AdminController],
  providers: [AdminService, StaffGuard],
})
export class AdminModule {}
