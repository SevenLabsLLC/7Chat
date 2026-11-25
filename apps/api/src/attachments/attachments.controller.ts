import { Controller, Get, Param, Post, Req, Res, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import { idParamSchema } from "@7chat/validation";
import type { Request, Response } from "express";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { AttachmentsService } from "./attachments.service";
import { MultipartUploads } from "./multipart";

const conversationParams = z.object({ id: z.string().min(1).max(40) });

@ApiTags("attachments")
@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller()
export class AttachmentsController {
  constructor(
    private readonly attachments: AttachmentsService,
    private readonly multipart: MultipartUploads,
  ) {}

  @Post("conversations/:id/attachments")
  @ApiOperation({ summary: "Upload a file for a conversation you can write in. It is not scanned for malware." })
  async upload(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(conversationParams)) params: { id: string },
    @Req() req: Request,
  ) {
    const file = await this.multipart.read(req);
    return this.attachments.save(user.id, params.id, file);
  }

  @Get("attachments/:id")
  @ApiOperation({ summary: "Download a file the caller is allowed to read" })
  async download(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Res() res: Response,
  ) {
    const file = await this.attachments.open(user.id, params.id);
    const ascii = file.filename.replace(/[^\w.\- ()]+/g, "_");
    const disposition = file.inline ? "inline" : "attachment";
    res.setHeader("Content-Type", file.contentType);
    res.setHeader("Content-Length", String(file.sizeBytes));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
    );
    file.stream.on("error", () => {
      if (!res.headersSent) res.status(404).end();
      else res.destroy();
    });
    file.stream.pipe(res);
  }
}
