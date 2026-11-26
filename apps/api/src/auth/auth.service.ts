import { ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import type { AuthSession } from "@7chat/types";
import type { LoginInput, RegisterInput } from "@7chat/validation";
import { Prisma } from "@prisma/client";
import { toPublicUser } from "../common/public-user";
import { PrismaService } from "../prisma/prisma.service";
import { PasswordService } from "./password.service";
import { SessionService, type SessionMeta } from "./session.service";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
  ) {}

  async register(input: RegisterInput, meta: SessionMeta): Promise<AuthSession> {
    const passwordHash = await this.passwords.hash(input.password);
    try {
      const user = await this.prisma.user.create({
        data: {
          email: input.email,
          username: input.username,
          displayName: input.displayName ?? input.username,
          passwordHash,
        },
      });
      const session = await this.sessions.create(user.id, meta);
      return { user: toPublicUser(user), ...session };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const target = JSON.stringify(error.meta?.target ?? "");
        if (target.includes("email")) {
          throw new ConflictException("An account with that email already exists");
        }
        if (target.includes("username")) {
          throw new ConflictException("That username is taken");
        }
        throw new ConflictException("Account already exists");
      }
      throw error;
    }
  }

  async login(input: LoginInput, meta: SessionMeta): Promise<AuthSession> {
    const identifier = input.identifier.trim();
    const user = identifier.includes("@")
      ? await this.prisma.user.findUnique({ where: { email: identifier.toLowerCase() } })
      : await this.prisma.user.findUnique({ where: { username: identifier.toLowerCase() } });

    if (!user) {
      await this.passwords.verifyDummy(input.password);
      throw new UnauthorizedException("Invalid email/username or password");
    }

    const matches = await this.passwords.verify(user.passwordHash, input.password);
    if (!matches || user.bot) {
      throw new UnauthorizedException("Invalid email/username or password");
    }

    const session = await this.sessions.create(user.id, meta);
    return { user: toPublicUser(user), ...session };
  }
}
