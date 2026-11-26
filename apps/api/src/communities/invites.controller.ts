import { Controller, Param, Post, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard";
import { UserOnlyGuard } from "../auth/user-only.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { CommunitiesService } from "./communities.service";

const codeParam = z.object({
  code: z
    .string()
    .trim()
    .min(4)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, "Invalid invite code"),
});

@ApiTags("invites")
@ApiCookieAuth()
@UseGuards(AuthGuard, UserOnlyGuard)
@Controller("invites")
export class InvitesController {
  constructor(private readonly communities: CommunitiesService) {}

  @Post(":code/join")
  @ApiOperation({ summary: "Join a community with an invite code" })
  join(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(codeParam)) params: { code: string }) {
    return this.communities.joinInvite(user.id, params.code);
  }
}
