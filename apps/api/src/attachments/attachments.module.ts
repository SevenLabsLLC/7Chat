import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AuthModule } from "../auth/auth.module";
import { API_ENV } from "../env";
import type { ApiEnv } from "@7chat/config";
import { AttachmentsController } from "./attachments.controller";
import { AttachmentsService } from "./attachments.service";
import { MultipartUploads } from "./multipart";
import { NotScannedAttachmentScanner } from "./scanner";
import { OBJECT_STORAGE, createObjectStorage } from "./storage";

@Module({
  imports: [AuthModule, AccessModule],
  controllers: [AttachmentsController],
  providers: [
    AttachmentsService,
    MultipartUploads,
    NotScannedAttachmentScanner,
    {
      provide: OBJECT_STORAGE,
      inject: [API_ENV],
      useFactory: (env: ApiEnv) => createObjectStorage(env),
    },
  ],
  exports: [AttachmentsService, MultipartUploads, OBJECT_STORAGE],
})
export class AttachmentsModule {}
