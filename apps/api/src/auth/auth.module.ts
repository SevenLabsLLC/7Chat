import { Module } from "@nestjs/common";
import { MailModule } from "../mail/mail.module";
import { SocketSessionModule } from "../realtime/socket-session.module";
import { AccountMailService } from "./account-mail.service";
import { AuthRateLimitGuard } from "./auth-rate-limit.guard";
import { AuthController } from "./auth.controller";
import { AuthGuard } from "./auth.guard";
import { AuthService } from "./auth.service";
import { BotCredentialService } from "./bot-credential.service";
import { OidcService } from "./oidc.service";
import { PasswordService } from "./password.service";
import { PermissionsGuard } from "./permissions.guard";
import { SessionService } from "./session.service";
import { UserOnlyGuard } from "./user-only.guard";

@Module({
  imports: [MailModule, SocketSessionModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    AccountMailService,
    OidcService,
    PasswordService,
    SessionService,
    AuthGuard,
    AuthRateLimitGuard,
    PermissionsGuard,
    BotCredentialService,
    UserOnlyGuard,
  ],
  exports: [
    AuthGuard,
    PermissionsGuard,
    SessionService,
    PasswordService,
    BotCredentialService,
    UserOnlyGuard,
  ],
})
export class AuthModule {}
