import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import { createThreadSchema, type CreateThreadInput } from "@7chat/validation";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ThreadsService } from "./threads.service";

const params = z.object({
  id: z.string().min(1).max(40),
  messageId: z.string().min(1).max(40),
});
const conversationParams = z.object({ id: z.string().min(1).max(40) });

@ApiTags("threads")
@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("conversations")
export class ThreadsController {
  constructor(private readonly threads: ThreadsService) {}

  @Get(":id/threads")
  @ApiOperation({ summary: "Threads started from messages in a conversation the caller can read" })
  list(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(conversationParams)) route: { id: string }) {
    return this.threads.list(user.id, route.id);
  }

  @Post(":id/messages/:messageId/threads")
  @ApiOperation({ summary: "Start a thread from a message, or reply if one already exists" })
  create(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(params)) route: { id: string; messageId: string },
    @Body(new ZodValidationPipe(createThreadSchema)) body: CreateThreadInput,
  ) {
    return this.threads.create(user.id, route.id, route.messageId, body);
  }
}
