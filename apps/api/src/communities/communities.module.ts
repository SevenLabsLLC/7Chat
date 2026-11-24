import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AuthModule } from "../auth/auth.module";
import { MessagesModule } from "../messages/messages.module";
import { UsersModule } from "../users/users.module";
import { CommunitiesController } from "./communities.controller";
import { CommunitiesService } from "./communities.service";
import { InvitesController } from "./invites.controller";

@Module({
  imports: [AuthModule, AccessModule, UsersModule, MessagesModule],
  controllers: [CommunitiesController, InvitesController],
  providers: [CommunitiesService],
})
export class CommunitiesModule {}
