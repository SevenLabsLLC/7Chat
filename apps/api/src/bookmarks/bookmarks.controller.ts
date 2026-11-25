import { Body, Controller, Delete, Get, Param, Put, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import { bookmarkSchema, idParamSchema, type BookmarkInput } from "@7chat/validation";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { BookmarksService } from "./bookmarks.service";

@ApiTags("bookmarks")
@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("bookmarks")
export class BookmarksController {
  constructor(private readonly bookmarks: BookmarksService) {}

  @Get()
  @ApiOperation({ summary: "Messages the caller saved and can still read" })
  list(@CurrentUser() user: PublicUser) {
    return this.bookmarks.list(user.id);
  }

  @Put()
  @ApiOperation({ summary: "Save a message the caller can read" })
  save(@CurrentUser() user: PublicUser, @Body(new ZodValidationPipe(bookmarkSchema)) body: BookmarkInput) {
    return this.bookmarks.save(user.id, body.messageId);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Remove a saved message" })
  remove(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.bookmarks.remove(user.id, params.id);
  }
}
