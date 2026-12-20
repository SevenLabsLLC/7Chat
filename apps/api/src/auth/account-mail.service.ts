import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import { passwordResetMessage, verificationMessage } from "@7chat/mail";
import type { EmailVerificationConfirmInput, PasswordResetConfirmInput, PasswordResetRequestInput } from "@7chat/validation";
import { API_ENV } from "../env";
import { PrismaService } from "../prisma/prisma.service";
import { MailService } from "../mail/mail.service";
import { PasswordService } from "./password.service";
import { SessionService } from "./session.service";
import { hashSessionToken, generateSessionToken } from "./session-token";

const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;

@Injectable()
export class AccountMailService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly mail: MailService,
    private readonly sessions: SessionService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async requestVerification(userId: string): Promise<{ ok: true; alreadyVerified: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new BadRequestException("Account not found");
    if (user.emailVerifiedAt) return { ok: true, alreadyVerified: true };

    await this.prisma.emailVerificationToken.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: new Date() },
    });
    const token = generateSessionToken();
    await this.prisma.emailVerificationToken.create({
      data: {
        userId,
        tokenHash: hashSessionToken(token),
        expiresAt: new Date(Date.now() + VERIFY_TTL_MS),
      },
    });
    const link = `${this.env.PUBLIC_APP_URL.replace(/\/$/, "")}/verify?token=${encodeURIComponent(token)}`;
    const message = verificationMessage(link);
    await this.mail.enqueue({
      toAddress: user.email,
      subject: message.subject,
      textBody: message.text,
      kind: "verification",
    });
    return { ok: true, alreadyVerified: false };
  }

  async confirmVerification(input: EmailVerificationConfirmInput): Promise<{ ok: true }> {
    const row = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashSessionToken(input.token) },
    });
    if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException("That link is invalid or expired");
    }
    const claimed = await this.prisma.emailVerificationToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) throw new BadRequestException("That link is invalid or expired");
    await this.prisma.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: new Date() } });
    return { ok: true };
  }

  async requestPasswordReset(input: PasswordResetRequestInput): Promise<{ ok: true }> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user || user.bot) return { ok: true };

    await this.prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    const token = generateSessionToken();
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashSessionToken(token),
        expiresAt: new Date(Date.now() + RESET_TTL_MS),
      },
    });
    const link = `${this.env.PUBLIC_APP_URL.replace(/\/$/, "")}/reset?token=${encodeURIComponent(token)}`;
    const message = passwordResetMessage(link);
    await this.mail.enqueue({
      toAddress: user.email,
      subject: message.subject,
      textBody: message.text,
      kind: "password_reset",
    });
    return { ok: true };
  }

  async confirmPasswordReset(input: PasswordResetConfirmInput): Promise<{ ok: true }> {
    const row = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashSessionToken(input.token) },
    });
    if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException("That link is invalid or expired");
    }
    const claimed = await this.prisma.passwordResetToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) throw new BadRequestException("That link is invalid or expired");
    const passwordHash = await this.passwords.hash(input.password);
    await this.prisma.user.update({ where: { id: row.userId }, data: { passwordHash } });
    await this.sessions.revokeAllForUser(row.userId);
    return { ok: true };
  }
}
