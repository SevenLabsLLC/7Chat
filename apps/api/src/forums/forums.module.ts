import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AuthModule } from "../auth/auth.module";
import { UsersModule } from "../users/users.module";
import { ForumsController } from "./forums.controller";
import { ForumsService } from "./forums.service";

@Module({
  imports: [AuthModule, AccessModule, UsersModule],
  controllers: [ForumsController],
  providers: [ForumsService],
})
export class ForumsModule {}
