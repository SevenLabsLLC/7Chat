import { Controller, Get, Param, Query, Res, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import type { Response } from "express";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ImageMediaService } from "./image-media.service";
import type { MediaKind } from "./media-paths";

const userParams = z.object({ userId: z.string().min(1).max(40) });
const communityParams = z.object({ communityId: z.string().min(1).max(40) });
const sizeQuery = z.object({
  size: z.preprocess(
    (value) => (value === undefined || value === "" ? undefined : value),
    z.coerce.number().int().min(1).max(4096).optional(),
  ),
});

@ApiTags("media")
@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("media")
export class MediaController {
  constructor(private readonly images: ImageMediaService) {}

  @Get("users/:userId/avatar")
  @ApiOperation({ summary: "Read a stored avatar. Requires a session. Bytes are image/webp and are not malware-scanned." })
  avatar(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(userParams)) params: { userId: string },
    @Query(new ZodValidationPipe(sizeQuery)) query: { size?: number },
    @Res() res: Response,
  ) {
    return this.send(user.id, "users", params.userId, "avatar", query.size, res);
  }

  @Get("users/:userId/banner")
  @ApiOperation({ summary: "Read a stored profile banner. Requires a session." })
  banner(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(userParams)) params: { userId: string },
    @Query(new ZodValidationPipe(sizeQuery)) query: { size?: number },
    @Res() res: Response,
  ) {
    return this.send(user.id, "users", params.userId, "banner", query.size, res);
  }

  @Get("communities/:communityId/icon")
  @ApiOperation({ summary: "Read a stored community icon. Requires a session. A private community requires membership." })
  icon(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(communityParams)) params: { communityId: string },
    @Query(new ZodValidationPipe(sizeQuery)) query: { size?: number },
    @Res() res: Response,
  ) {
    return this.send(user.id, "communities", params.communityId, "icon", query.size, res);
  }

  @Get("communities/:communityId/banner")
  @ApiOperation({ summary: "Read a stored community banner. Requires a session. A private community requires membership." })
  communityBanner(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(communityParams)) params: { communityId: string },
    @Query(new ZodValidationPipe(sizeQuery)) query: { size?: number },
    @Res() res: Response,
  ) {
    return this.send(user.id, "communities", params.communityId, "banner", query.size, res);
  }

  private async send(
    viewerId: string,
    owner: "users" | "communities",
    id: string,
    kind: MediaKind,
    size: number | undefined,
    res: Response,
  ) {
    const file = await this.images.open(viewerId, owner, id, kind, size);
    res.setHeader("Content-Type", file.contentType);
    res.setHeader("Content-Length", String(file.sizeBytes));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Disposition", `inline; filename="${file.filename}"`);
    file.stream.on("error", () => {
      if (!res.headersSent) res.status(404).end();
      else res.destroy();
    });
    file.stream.pipe(res);
  }
}
