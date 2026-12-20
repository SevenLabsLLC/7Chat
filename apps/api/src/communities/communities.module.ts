import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AttachmentsModule } from "../attachments/attachments.module";
import { AuthModule } from "../auth/auth.module";
import { MediaModule } from "../media/media.module";
import { MessagesModule } from "../messages/messages.module";
import { ModerationModule } from "../moderation/moderation.module";
import { SocketSessionModule } from "../realtime/socket-session.module";
import { UsersModule } from "../users/users.module";
import { CommunitiesController } from "./communities.controller";
import { CommunitiesService } from "./communities.service";
import { InvitesController } from "./invites.controller";

@Module({
  imports: [
    AuthModule,
    AccessModule,
    UsersModule,
    MessagesModule,
    ModerationModule,
    AttachmentsModule,
    MediaModule,
    SocketSessionModule,
  ],
  controllers: [CommunitiesController, InvitesController],
  providers: [CommunitiesService],
})
export class CommunitiesModule {}
