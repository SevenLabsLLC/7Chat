import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AuthModule } from "../auth/auth.module";
import { MessagesModule } from "../messages/messages.module";
import { ModerationModule } from "../moderation/moderation.module";
import { BotSelfController, CommunityBotsController, DevelopersController } from "./bots.controller";
import { BotsService } from "./bots.service";
import { WebhookRateLimitGuard } from "./webhook-rate-limit.guard";
import { WebhooksController } from "./webhooks.controller";
import { WebhooksService } from "./webhooks.service";

@Module({
  imports: [AuthModule, AccessModule, MessagesModule, ModerationModule],
  controllers: [DevelopersController, CommunityBotsController, BotSelfController, WebhooksController],
  providers: [BotsService, WebhooksService, WebhookRateLimitGuard],
})
export class BotsModule {}
