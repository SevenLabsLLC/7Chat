import { Module } from "@nestjs/common";
import { MailModule } from "../mail/mail.module";
import { AccountMailService } from "./account-mail.service";
import { AuthRateLimitGuard } from "./auth-rate-limit.guard";
import { AuthController } from "./auth.controller";
import { AuthGuard } from "./auth.guard";
import { AuthService } from "./auth.service";
import { PasswordService } from "./password.service";
import { PermissionsGuard } from "./permissions.guard";
import { SessionService } from "./session.service";

@Module({
  imports: [MailModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    AccountMailService,
    PasswordService,
    SessionService,
    AuthGuard,
    AuthRateLimitGuard,
    PermissionsGuard,
  ],
  exports: [AuthGuard, PermissionsGuard, SessionService],
})
export class AuthModule {}
