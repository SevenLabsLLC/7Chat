import { Body, Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import {
  createWebhookSchema,
  webhookMessageSchema,
  type CreateWebhookInput,
  type WebhookMessageInput,
} from "@7chat/validation";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { UserOnlyGuard } from "../auth/user-only.guard";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { WebhookRateLimitGuard } from "./webhook-rate-limit.guard";
import { WebhooksService } from "./webhooks.service";

const idSchema = z.string().min(1).max(40);
const communityParams = z.object({ id: idSchema });
const channelParams = z.object({ id: idSchema, channelId: idSchema });
const webhookParams = z.object({ id: idSchema, webhookId: idSchema });
const executeParams = z.object({
  id: idSchema,
  token: z.string().trim().min(20).max(256),
});

@ApiTags("webhooks")
@Controller()
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Get("communities/:id/webhooks")
  @UseGuards(AuthGuard, UserOnlyGuard)
  @ApiOperation({ summary: "Incoming webhooks in this community. Requires ManageChannels. Tokens are not listed." })
  list(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(communityParams)) params: { id: string }) {
    return this.webhooks.list(user.id, params.id);
  }

  @Post("communities/:id/channels/:channelId/webhooks")
  @HttpCode(201)
  @UseGuards(AuthGuard, UserOnlyGuard)
  @ApiOperation({ summary: "Create an incoming webhook. The token and execute path are returned once." })
  create(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(channelParams)) params: { id: string; channelId: string },
    @Body(new ZodValidationPipe(createWebhookSchema)) body: CreateWebhookInput,
  ) {
    return this.webhooks.create(user.id, params.id, params.channelId, body);
  }

  @Delete("communities/:id/webhooks/:webhookId")
  @UseGuards(AuthGuard, UserOnlyGuard)
  revoke(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(webhookParams)) params: { id: string; webhookId: string },
  ) {
    return this.webhooks.revoke(user.id, params.id, params.webhookId);
  }

  @Post("webhooks/:id/:token")
  @HttpCode(201)
  @UseGuards(WebhookRateLimitGuard)
  @ApiOperation({ summary: "Post a message as an incoming webhook. No session. The token is the secret." })
  execute(
    @Param(new ZodValidationPipe(executeParams)) params: { id: string; token: string },
    @Body(new ZodValidationPipe(webhookMessageSchema)) body: WebhookMessageInput,
  ) {
    return this.webhooks.execute(params.id, params.token, body);
  }
}
