import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import {
  createForumPostSchema,
  createForumReplySchema,
  type CreateForumPostInput,
  type CreateForumReplyInput,
} from "@7chat/validation";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ForumsService } from "./forums.service";

const channelParams = z.object({ channelId: z.string().min(1).max(40) });
const postParams = z.object({
  channelId: z.string().min(1).max(40),
  postId: z.string().min(1).max(40),
});

@ApiTags("forums")
@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("channels")
export class ForumsController {
  constructor(private readonly forums: ForumsService) {}

  @Get(":channelId/posts")
  @ApiOperation({ summary: "Posts in a forum channel the caller can view" })
  list(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(channelParams)) params: { channelId: string },
  ) {
    return this.forums.list(user.id, params.channelId);
  }

  @Post(":channelId/posts")
  @ApiOperation({ summary: "Create a forum post" })
  create(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(channelParams)) params: { channelId: string },
    @Body(new ZodValidationPipe(createForumPostSchema)) body: CreateForumPostInput,
  ) {
    return this.forums.create(user.id, params.channelId, body);
  }

  @Get(":channelId/posts/:postId")
  @ApiOperation({ summary: "One forum post and its replies" })
  get(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(postParams)) params: { channelId: string; postId: string },
  ) {
    return this.forums.get(user.id, params.channelId, params.postId);
  }

  @Post(":channelId/posts/:postId/replies")
  @ApiOperation({ summary: "Reply to a forum post" })
  reply(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(postParams)) params: { channelId: string; postId: string },
    @Body(new ZodValidationPipe(createForumReplySchema)) body: CreateForumReplyInput,
  ) {
    return this.forums.reply(user.id, params.channelId, params.postId, body);
  }
}
