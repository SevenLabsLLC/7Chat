import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import { updateProfileSchema, usernameParamSchema, type UpdateProfileInput } from "@7chat/validation";
import type { Request } from "express";
import { MultipartUploads } from "../attachments/multipart";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { AuthGuard } from "../auth/auth.guard";
import { UserOnlyGuard } from "../auth/user-only.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { UsersService } from "./users.service";

@ApiTags("users")
@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("users")
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly multipart: MultipartUploads,
  ) {}

  @Patch("me")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Update the signed-in profile" })
  updateMe(
    @CurrentUser() user: PublicUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: UpdateProfileInput,
  ) {
    return this.users.updateMe(user.id, body);
  }

  @Post("me/avatar")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Upload the signed-in user's avatar. Re-encoded to WebP. Not malware-scanned." })
  async uploadAvatar(@CurrentUser() user: PublicUser, @Req() req: Request) {
    return this.users.setImage(user.id, "avatar", await this.multipart.read(req));
  }

  @Delete("me/avatar")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Remove the signed-in user's avatar and delete the stored file" })
  clearAvatar(@CurrentUser() user: PublicUser) {
    return this.users.clearImage(user.id, "avatar");
  }

  @Post("me/banner")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Upload the signed-in user's banner. Re-encoded to WebP. Not malware-scanned." })
  async uploadBanner(@CurrentUser() user: PublicUser, @Req() req: Request) {
    return this.users.setImage(user.id, "banner", await this.multipart.read(req));
  }

  @Delete("me/banner")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Remove the signed-in user's banner and delete the stored file" })
  clearBanner(@CurrentUser() user: PublicUser) {
    return this.users.clearImage(user.id, "banner");
  }

  @Get(":username")
  @ApiOperation({ summary: "Public profile with live presence" })
  byUsername(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(usernameParamSchema)) params: { username: string },
  ) {
    return this.users.profileByUsername(params.username, user.id);
  }
}
