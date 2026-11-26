import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AttachmentsModule } from "../attachments/attachments.module";
import { AuthModule } from "../auth/auth.module";
import { ImageMediaService } from "./image-media.service";
import { MediaController } from "./media.controller";

@Module({
  imports: [AuthModule, AccessModule, AttachmentsModule],
  controllers: [MediaController],
  providers: [ImageMediaService],
  exports: [ImageMediaService],
})
export class MediaModule {}
