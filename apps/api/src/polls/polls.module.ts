import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AuthModule } from "../auth/auth.module";
import { MessagesModule } from "../messages/messages.module";
import { RealtimeModule } from "../realtime/realtime.module";
import { PollsController } from "./polls.controller";
import { PollsService } from "./polls.service";

@Module({
  imports: [AuthModule, AccessModule, MessagesModule, RealtimeModule],
  controllers: [PollsController],
  providers: [PollsService],
})
export class PollsModule {}
