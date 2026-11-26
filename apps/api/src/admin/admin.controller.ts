import { Controller, Get, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import { idParamSchema } from "@7chat/validation";
import { AuthGuard } from "../auth/auth.guard";
import { UserOnlyGuard } from "../auth/user-only.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ModerationRateLimitGuard } from "../moderation/moderation-rate-limit.guard";
import { ModerationService } from "../moderation/moderation.service";
import { AdminService } from "./admin.service";
import { StaffGuard } from "./staff.guard";

@ApiTags("admin")
@ApiCookieAuth()
@ApiBearerAuth()
@Controller("admin")
@UseGuards(AuthGuard, UserOnlyGuard, StaffGuard)
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly moderation: ModerationService,
  ) {}

  @Get("users")
  @ApiOperation({ summary: "List recent accounts. Staff only. Password hashes are not included." })
  users() {
    return this.admin.users();
  }

  @Get("communities")
  @ApiOperation({ summary: "List recent communities. Staff only." })
  communities() {
    return this.admin.communities();
  }

  @Post("users/:id/revoke-sessions")
  @HttpCode(200)
  @ApiOperation({ summary: "Revoke every live session for an account. Staff only." })
  revoke(@Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.admin.revokeSessions(params.id);
  }

  @Get("reports")
  @ApiOperation({ summary: "Latest reports across communities. Staff only. This is a queue, not a case system." })
  reports() {
    return this.moderation.staffReports();
  }

  @Post("reports/:id/review")
  @HttpCode(200)
  @UseGuards(ModerationRateLimitGuard)
  @ApiOperation({ summary: "Mark a report reviewed. Staff only. TOTP is not required because it is not implemented." })
  review(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
  ) {
    return this.moderation.reviewReport(user.id, params.id);
  }

  @Get("audit")
  @ApiOperation({ summary: "Latest audit events across communities. Staff only." })
  audit() {
    return this.moderation.staffAudit();
  }
}
