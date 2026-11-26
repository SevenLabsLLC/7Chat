import { Body, Controller, HttpCode, Post, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import { createReportSchema, type CreateReportInput } from "@7chat/validation";
import { AuthGuard } from "../auth/auth.guard";
import { UserOnlyGuard } from "../auth/user-only.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ReportRateLimitGuard } from "./moderation-rate-limit.guard";
import { ModerationService } from "./moderation.service";

@ApiTags("reports")
@ApiCookieAuth()
@Controller("reports")
@UseGuards(AuthGuard, UserOnlyGuard, ReportRateLimitGuard)
export class ReportsController {
  constructor(private readonly moderation: ModerationService) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: "Report a message or a user. Rate limited. This is not a case-management system." })
  create(
    @CurrentUser() user: PublicUser,
    @Body(new ZodValidationPipe(createReportSchema)) body: CreateReportInput,
  ) {
    return this.moderation.createReport(user.id, body);
  }
}
