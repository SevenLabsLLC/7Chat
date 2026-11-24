import { Module } from "@nestjs/common";
import { AuthRateLimitGuard } from "./auth-rate-limit.guard";
import { AuthController } from "./auth.controller";
import { AuthGuard } from "./auth.guard";
import { AuthService } from "./auth.service";
import { PasswordService } from "./password.service";
import { PermissionsGuard } from "./permissions.guard";
import { SessionService } from "./session.service";

@Module({
  controllers: [AuthController],
  providers: [AuthService, PasswordService, SessionService, AuthGuard, AuthRateLimitGuard, PermissionsGuard],
  exports: [AuthGuard, PermissionsGuard, SessionService],
})
export class AuthModule {}
