import { Body, Controller, Delete, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import { friendRequestSchema, idParamSchema, usernameParamSchema } from "@7chat/validation";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { AuthGuard } from "../auth/auth.guard";
import { UserOnlyGuard } from "../auth/user-only.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { FriendsService } from "./friends.service";

@ApiTags("friends")
@ApiCookieAuth()
@UseGuards(AuthGuard, UserOnlyGuard)
@Controller("friends")
export class FriendsController {
  constructor(private readonly friends: FriendsService) {}

  @Get()
  @ApiOperation({ summary: "Friends, requests, and people you have blocked" })
  list(@CurrentUser() user: PublicUser) {
    return this.friends.list(user.id);
  }

  @Get("mutual/:username")
  @ApiOperation({ summary: "Mutual friends with another user" })
  mutual(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(usernameParamSchema)) params: { username: string },
  ) {
    return this.friends.mutual(user.id, params.username);
  }

  @Post("requests")
  @ApiOperation({ summary: "Send a friend request by username" })
  request(
    @CurrentUser() user: PublicUser,
    @Body(new ZodValidationPipe(friendRequestSchema)) body: { username: string },
  ) {
    return this.friends.request(user.id, body.username);
  }

  @Post("requests/:id/accept")
  @ApiOperation({ summary: "Accept a friend request" })
  accept(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.friends.accept(user.id, params.id);
  }

  @Post("requests/:id/decline")
  @ApiOperation({ summary: "Decline a friend request" })
  decline(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.friends.decline(user.id, params.id);
  }

  @Delete("requests/:id")
  @ApiOperation({ summary: "Cancel a friend request you sent" })
  cancel(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.friends.cancel(user.id, params.id);
  }

  @Post("blocks")
  @ApiOperation({ summary: "Block a user by username" })
  block(
    @CurrentUser() user: PublicUser,
    @Body(new ZodValidationPipe(friendRequestSchema)) body: { username: string },
  ) {
    return this.friends.block(user.id, body.username);
  }

  @Delete("blocks/:id")
  @ApiOperation({ summary: "Remove a block you created" })
  unblock(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.friends.unblock(user.id, params.id);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Remove a friend" })
  remove(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.friends.remove(user.id, params.id);
  }
}
