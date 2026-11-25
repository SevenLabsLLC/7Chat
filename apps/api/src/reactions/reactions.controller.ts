import { Body, Controller, Delete, Param, Put, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import { reactionSchema, type ReactionInput } from "@7chat/validation";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ReactionsService } from "./reactions.service";

const params = z.object({
  id: z.string().min(1).max(40),
  messageId: z.string().min(1).max(40),
});

@ApiTags("reactions")
@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("conversations")
export class ReactionsController {
  constructor(private readonly reactions: ReactionsService) {}

  @Put(":id/messages/:messageId/reactions")
  @ApiOperation({ summary: "Add an emoji reaction. Requires permission to send in the conversation." })
  add(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(params)) route: { id: string; messageId: string },
    @Body(new ZodValidationPipe(reactionSchema)) body: ReactionInput,
  ) {
    return this.reactions.add(user.id, route.id, route.messageId, body.emoji);
  }

  @Delete(":id/messages/:messageId/reactions")
  @ApiOperation({ summary: "Remove your own emoji reaction" })
  remove(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(params)) route: { id: string; messageId: string },
    @Body(new ZodValidationPipe(reactionSchema)) body: ReactionInput,
  ) {
    return this.reactions.remove(user.id, route.id, route.messageId, body.emoji);
  }
}
