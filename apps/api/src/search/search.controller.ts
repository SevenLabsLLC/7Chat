import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import { searchQuerySchema, type SearchQuery } from "@7chat/validation";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { SearchService } from "./search.service";

@ApiTags("search")
@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("search")
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  @ApiOperation({
    summary: "Search messages in conversations the caller can read. Uses Postgres full-text search.",
  })
  query(@CurrentUser() user: PublicUser, @Query(new ZodValidationPipe(searchQuerySchema)) query: SearchQuery) {
    return this.search.search(user.id, query);
  }
}
