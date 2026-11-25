import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import { idParamSchema, notificationPreferenceSchema, type NotificationPreferenceInput } from "@7chat/validation";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { NotificationsService } from "./notifications.service";

@ApiTags("notifications")
@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("notifications")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: "In-app notifications for the caller" })
  list(@CurrentUser() user: PublicUser) {
    return this.notifications.list(user.id);
  }

  @Post("read")
  @ApiOperation({ summary: "Mark every notification read" })
  readAll(@CurrentUser() user: PublicUser) {
    return this.notifications.markAllRead(user.id);
  }

  @Post(":id/read")
  @ApiOperation({ summary: "Mark one notification read" })
  read(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
  ) {
    return this.notifications.markRead(user.id, params.id);
  }

  @Get("preferences")
  @ApiOperation({ summary: "Quiet hours are stored and not enforced. Email and browser push are not implemented." })
  preferences(@CurrentUser() user: PublicUser) {
    return this.notifications.preferences(user.id);
  }

  @Patch("preferences")
  @ApiOperation({ summary: "Store quiet-hour fields. They do not change delivery." })
  updatePreferences(
    @CurrentUser() user: PublicUser,
    @Body(new ZodValidationPipe(notificationPreferenceSchema)) body: NotificationPreferenceInput,
  ) {
    return this.notifications.updatePreferences(user.id, body);
  }
}
