import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import type { Request } from "express";
import multer from "multer";
import { API_ENV } from "../env";
import type { UploadedFile } from "./attachments.service";

@Injectable()
export class MultipartUploads {
  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}

  read(req: Request): Promise<UploadedFile> {
    const upload = multer({
      storage: multer.memoryStorage(),
      limits: { fileSize: this.env.ATTACHMENT_MAX_BYTES, files: 1 },
    }).single("file");
    return new Promise((resolve, reject) => {
      upload(req, req.res!, (error: unknown) => {
        if (error) {
          if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
            reject(new BadRequestException("File is too large"));
            return;
          }
          reject(new BadRequestException("Upload could not be read"));
          return;
        }
        const file = (req as Request & { file?: Express.Multer.File }).file;
        if (!file) {
          reject(new BadRequestException("Choose a file"));
          return;
        }
        resolve({
          buffer: file.buffer,
          originalname: file.originalname,
          mimetype: file.mimetype,
          size: file.size,
        });
      });
    });
  }
}
