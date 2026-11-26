import { randomBytes } from "node:crypto";
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import type { AttachmentView } from "@7chat/types";
import type { Readable } from "node:stream";
import { AccessService } from "../access/access.service";
import { API_ENV } from "../env";
import { PrismaService } from "../prisma/prisma.service";
import { throwIfRedisRateLimitUnavailable } from "../redis/rate-limit";
import { RedisService } from "../redis/redis.service";
import { detectAttachmentType, isInlineType, sanitizeFilename } from "./file-types";
import { NotScannedAttachmentScanner } from "./scanner";
import { OBJECT_STORAGE, type ObjectStorage } from "./storage";

export interface UploadedFile {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

@Injectable()
export class AttachmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly redis: RedisService,
    private readonly scanner: NotScannedAttachmentScanner,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async save(userId: string, conversationId: string, file: UploadedFile): Promise<AttachmentView> {
    const access = await this.access.assertConversation(userId, conversationId, "write");
    if (access.channelType === "forum") {
      throw new BadRequestException("Forum channels use posts, not file attachments on the channel");
    }
    const limit = await this.redis.hit(
      `upload:${userId}`,
      this.env.UPLOAD_RATE_LIMIT_MAX,
      this.env.UPLOAD_RATE_LIMIT_WINDOW_SECONDS,
    );
    throwIfRedisRateLimitUnavailable(limit);
    if (!limit.allowed) {
      throw new HttpException(
        { message: "You are uploading too quickly", error: "Too Many Requests" },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!file.buffer || file.size <= 0) throw new BadRequestException("Choose a file");
    if (file.size > this.env.ATTACHMENT_MAX_BYTES || file.buffer.length > this.env.ATTACHMENT_MAX_BYTES) {
      throw new BadRequestException("File is too large");
    }
    const filename = sanitizeFilename(file.originalname || "file");
    const contentType = detectAttachmentType(file.buffer, file.mimetype || "", filename);
    if (!contentType) {
      throw new BadRequestException("That file type is not allowed. Use a png, jpeg, gif, webp, pdf, or txt file.");
    }
    const scan = await this.scanner.inspect({ sizeBytes: file.buffer.length, contentType });
    const extension = filename.includes(".") ? filename.slice(filename.lastIndexOf(".")) : "";
    const storageKey = `${access.communityId ?? "dm"}/${randomBytes(16).toString("hex")}${extension}`;
    await this.storage.put(storageKey, file.buffer, contentType);
    const row = await this.prisma.attachment.create({
      data: {
        ownerId: userId,
        communityId: access.communityId,
        conversationId,
        storageKey,
        filename,
        contentType,
        sizeBytes: file.buffer.length,
        scanStatus: scan.status,
      },
    });
    return toAttachment(row);
  }

  async open(userId: string, attachmentId: string): Promise<{
    stream: Readable;
    filename: string;
    contentType: string;
    sizeBytes: number;
    inline: boolean;
  }> {
    const row = await this.prisma.attachment.findUnique({
      where: { id: attachmentId },
      include: { message: { select: { deletedAt: true } } },
    });
    if (!row) throw new NotFoundException("Attachment not found");
    if (!row.messageId) {
      if (row.ownerId !== userId) throw new ForbiddenException("You cannot download this file");
    } else {
      if (row.message?.deletedAt) throw new NotFoundException("Attachment not found");
      const access = await this.access.assertConversation(userId, row.conversationId, "read");
      if ((row.communityId ?? null) !== (access.communityId ?? null)) {
        throw new ForbiddenException("You cannot download this file");
      }
    }
    try {
      const stream = await this.storage.open(row.storageKey);
      return {
        stream,
        filename: row.filename,
        contentType: row.contentType,
        sizeBytes: row.sizeBytes,
        inline: isInlineType(row.contentType),
      };
    } catch {
      throw new NotFoundException("Attachment not found");
    }
  }
}

export function toAttachment(row: {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  scanStatus: string;
}): AttachmentView {
  return {
    id: row.id,
    filename: row.filename,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    scanStatus: "not_scanned",
    url: `/api/v1/attachments/${row.id}`,
  };
}
