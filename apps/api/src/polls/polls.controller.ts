import { Body, Controller, Param, Post, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import {
  castVoteSchema,
  createPollSchema,
  idParamSchema,
  type CastVoteInput,
  type CreatePollInput,
} from "@7chat/validation";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { PollsService } from "./polls.service";

const conversationParams = z.object({ id: z.string().min(1).max(40) });

@ApiTags("polls")
@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller()
export class PollsController {
  constructor(private readonly polls: PollsService) {}

  @Post("conversations/:id/polls")
  @ApiOperation({ summary: "Create a poll. Each person has one vote and may change it until the poll is closed." })
  create(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(conversationParams)) params: { id: string },
    @Body(new ZodValidationPipe(createPollSchema)) body: CreatePollInput,
  ) {
    return this.polls.create(user.id, params.id, body);
  }

  @Post("polls/:id/votes")
  @ApiOperation({ summary: "Cast or change your vote. Rejected after the poll is closed." })
  vote(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(castVoteSchema)) body: CastVoteInput,
  ) {
    return this.polls.vote(user.id, params.id, body.optionId);
  }

  @Post("polls/:id/close")
  @ApiOperation({ summary: "Close a poll. The author or a community manager can close it." })
  close(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.polls.close(user.id, params.id);
  }
}
