import {
  Controller,
  Get,
  HttpCode,
  Logger,
  NotFoundException,
  NotImplementedException,
  Post,
  Req,
  Res,
  UseGuards,
  Body,
} from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { SchemaObject } from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";
import { Inject } from "@nestjs/common";
import { oidcSettings, type ApiEnv } from "@7chat/config";
import type { PublicUser } from "@7chat/types";
import {
  emailVerificationConfirmSchema,
  loginSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  registerSchema,
  type EmailVerificationConfirmInput,
  type LoginInput,
  type PasswordResetConfirmInput,
  type PasswordResetRequestInput,
  type RegisterInput,
} from "@7chat/validation";
import type { Request, Response } from "express";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { API_ENV } from "../env";
import { AuthRateLimitGuard } from "./auth-rate-limit.guard";
import { AuthGuard } from "./auth.guard";
import { UserOnlyGuard } from "./user-only.guard";
import { AccountMailService } from "./account-mail.service";
import { AuthService } from "./auth.service";
import { PermissionsGuard } from "./permissions.guard";
import { clearSessionCookie, readOidcTransactionCookie, readSessionToken, setOidcTransactionCookie, setSessionCookie, clearOidcTransactionCookie } from "./cookies";
import { CurrentUser } from "./current-user.decorator";
import { appUrl, oidcCallbackUrl, oidcErrorCode, oidcSignInErrorUrl } from "./oidc-flow";
import { OidcService } from "./oidc.service";
import type { SessionMeta } from "./session.service";
import { SessionService } from "./session.service";

const registerBody: SchemaObject = {
  type: "object",
  required: ["email", "username", "password"],
  properties: {
    email: { type: "string", format: "email" },
    username: { type: "string", minLength: 3, maxLength: 32 },
    password: { type: "string", format: "password", minLength: 10, maxLength: 128 },
    displayName: { type: "string", maxLength: 64 },
  },
};

const loginBody: SchemaObject = {
  type: "object",
  required: ["identifier", "password"],
  properties: {
    identifier: { type: "string", description: "Email or username" },
    password: { type: "string", format: "password" },
  },
};

@ApiTags("auth")
@Controller("auth")
@UseGuards(AuthRateLimitGuard)
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly auth: AuthService,
    private readonly accounts: AccountMailService,
    private readonly sessions: SessionService,
    private readonly oidc: OidcService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  @Post("register")
  @HttpCode(201)
  @ApiOperation({ summary: "Create an account and a session" })
  @ApiBody({ schema: registerBody })
  register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.issue(this.auth.register(body, metaFrom(request)), response);
  }

  @Post("login")
  @HttpCode(200)
  @ApiOperation({ summary: "Create a session for an existing account" })
  @ApiBody({ schema: loginBody })
  login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.issue(this.auth.login(body, metaFrom(request)), response);
  }

  @Get("oidc")
  @ApiOperation({
    summary: "Whether Seven Labs ID sign-in is enabled",
    description:
      "Password login stays available either way. A Seven Labs account does not create a 7Chat user or set staff.",
  })
  oidcStatus() {
    return { enabled: this.env.OIDC_ENABLED };
  }

  @Get("oidc/start")
  @ApiOperation({
    summary: "Redirect the browser to Seven Labs ID",
    description:
      "Authorization code with S256 PKCE. The code verifier stays in an httpOnly cookie on this host. 404 while OIDC_ENABLED is false.",
  })
  async oidcStart(@Res() response: Response): Promise<void> {
    if (!this.env.OIDC_ENABLED) throw new NotFoundException();
    try {
      const started = await this.oidc.begin();
      setOidcTransactionCookie(response, this.env, started.transaction);
      response.redirect(302, started.url);
    } catch (error) {
      this.redirectOidcError(response, error);
    }
  }

  @Get("oidc/callback")
  @ApiOperation({
    summary: "Finish Seven Labs ID sign-in and set the 7Chat session cookie",
    description:
      "Exchanges the code on the server and links an existing 7Chat account. The Keycloak tokens are not sent to the browser. 404 while OIDC_ENABLED is false.",
  })
  async oidcCallback(@Req() request: Request, @Res() response: Response): Promise<void> {
    if (!this.env.OIDC_ENABLED) throw new NotFoundException();
    const transaction = readOidcTransactionCookie(request);
    clearOidcTransactionCookie(response, this.env);
    try {
      const settings = oidcSettings(this.env);
      if (!settings) throw new NotFoundException();
      const identity = await this.oidc.finish(oidcCallbackUrl(settings.redirectUri, request.originalUrl), transaction);
      const session = await this.auth.signInWithOidc(identity, metaFrom(request));
      setSessionCookie(response, this.env, session.sessionToken);
      response.redirect(302, appUrl(this.env.PUBLIC_APP_URL, "/"));
    } catch (error) {
      this.redirectOidcError(response, error);
    }
  }

  @Post("logout")
  @HttpCode(200)
  @ApiOperation({ summary: "Revoke the current session cookie or bearer token" })
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = readSessionToken(request, this.env.SESSION_COOKIE_NAME);
    if (token) await this.sessions.revoke(token);
    clearSessionCookie(response, this.env);
    return { ok: true as const };
  }

  @Get("me")
  @UseGuards(AuthGuard, PermissionsGuard)
  @ApiCookieAuth()
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Return the signed-in user",
    description:
      "AuthGuard resolves the session first. PermissionsGuard then checks the global bit field, which stays 0. Community permissions are resolved per resource and are not on this route.",
  })
  me(@CurrentUser() user: PublicUser) {
    return { user };
  }

  @Post("email-verification/request")
  @HttpCode(202)
  @UseGuards(AuthGuard, UserOnlyGuard)
  @ApiCookieAuth()
  @ApiBearerAuth()
  @ApiOperation({ summary: "Queue a verification message for the signed-in account" })
  emailVerificationRequest(@CurrentUser() user: PublicUser) {
    return this.accounts.requestVerification(user.id);
  }

  @Post("email-verification/confirm")
  @HttpCode(200)
  @ApiOperation({ summary: "Mark the email verified with a single-use token" })
  emailVerificationConfirm(@Body(new ZodValidationPipe(emailVerificationConfirmSchema)) body: EmailVerificationConfirmInput) {
    return this.accounts.confirmVerification(body);
  }

  @Post("password-reset/request")
  @HttpCode(202)
  @ApiOperation({
    summary: "Queue a reset message when the email matches an account",
    description: "Always returns ok. A missing account does not send mail and is not disclosed.",
  })
  passwordResetRequest(@Body(new ZodValidationPipe(passwordResetRequestSchema)) body: PasswordResetRequestInput) {
    return this.accounts.requestPasswordReset(body);
  }

  @Post("password-reset/confirm")
  @HttpCode(200)
  @ApiOperation({ summary: "Set a new password and revoke existing sessions" })
  passwordResetConfirm(@Body(new ZodValidationPipe(passwordResetConfirmSchema)) body: PasswordResetConfirmInput) {
    return this.accounts.confirmPasswordReset(body);
  }

  @Post("totp/setup")
  @ApiOperation({ summary: "Not implemented in Milestone 1" })
  totpSetup(): never {
    throw new NotImplementedException("TOTP is not implemented in Milestone 1");
  }

  @Post("webauthn/register")
  @ApiOperation({ summary: "Not implemented in Milestone 1" })
  webauthnRegister(): never {
    throw new NotImplementedException("WebAuthn is not implemented in Milestone 1");
  }

  private async issue(
    pending: ReturnType<AuthService["register"]>,
    response: Response,
  ) {
    const session = await pending;
    setSessionCookie(response, this.env, session.sessionToken);
    return session;
  }

  private redirectOidcError(response: Response, error: unknown): void {
    const code = oidcErrorCode(error);
    this.logger.warn(`Seven Labs ID sign-in failed: ${code}`);
    if (response.headersSent) return;
    response.redirect(302, oidcSignInErrorUrl(this.env.PUBLIC_APP_URL, code));
  }
}

function metaFrom(request: Request): SessionMeta {
  return {
    userAgent: request.header("user-agent") ?? undefined,
    ipAddress: request.ip,
  };
}
