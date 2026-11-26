import { Body, Controller, Get, NotImplementedException, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import { updateProfileSchema, usernameParamSchema, type UpdateProfileInput } from "@7chat/validation";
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
  constructor(private readonly users: UsersService) {}

  @Patch("me")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Update the signed-in profile" })
  updateMe(
    @CurrentUser() user: PublicUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: UpdateProfileInput,
  ) {
    return this.users.updateMe(user.id, body);
  }

  @Post("me/media")
  @ApiOperation({
    summary: "Upload seam",
    description:
      "Object storage upload is not implemented. Set avatarUrl or bannerUrl on PATCH /users/me to an http(s) URL.",
  })
  uploadMedia(): never {
    throw new NotImplementedException(
      "Object storage upload is not implemented. Set avatarUrl or bannerUrl to an https URL.",
    );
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
