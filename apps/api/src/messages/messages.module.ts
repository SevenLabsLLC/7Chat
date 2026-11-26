import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AuthModule } from "../auth/auth.module";
import { ModerationModule } from "../moderation/moderation.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { RealtimeModule } from "../realtime/realtime.module";
import { UsersModule } from "../users/users.module";
import { MessagePresenter } from "./message-presenter";
import { MessagesController } from "./messages.controller";
import { MessagesService } from "./messages.service";

@Module({
  imports: [AuthModule, AccessModule, UsersModule, RealtimeModule, NotificationsModule, ModerationModule],
  controllers: [MessagesController],
  providers: [MessagesService, MessagePresenter],
  exports: [MessagesService, MessagePresenter],
})
export class MessagesModule {}
