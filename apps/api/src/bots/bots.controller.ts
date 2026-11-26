import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import {
  createBotSchema,
  createBotTokenSchema,
  createCommandSchema,
  idParamSchema,
  installBotSchema,
  invokeCommandSchema,
  respondInteractionSchema,
  updateBotSchema,
  type CreateBotInput,
  type CreateBotTokenInput,
  type CreateCommandInput,
  type InstallBotInput,
  type InvokeCommandInput,
  type RespondInteractionInput,
  type UpdateBotInput,
} from "@7chat/validation";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { UserOnlyGuard } from "../auth/user-only.guard";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { BotsService } from "./bots.service";

const botParams = z.object({
  id: z.string().min(1).max(40),
});
const tokenParams = z.object({
  id: z.string().min(1).max(40),
  tokenId: z.string().min(1).max(40),
});
const commandParams = z.object({
  id: z.string().min(1).max(40),
  commandId: z.string().min(1).max(40),
});
const communityBotParams = z.object({
  id: z.string().min(1).max(40),
  botId: z.string().min(1).max(40),
});
const interactionParams = z.object({
  id: z.string().min(1).max(40),
});

@ApiTags("developers")
@ApiCookieAuth()
@UseGuards(AuthGuard, UserOnlyGuard)
@Controller("developers/bots")
export class DevelopersController {
  constructor(private readonly bots: BotsService) {}

  @Get()
  @ApiOperation({ summary: "Bots owned by the signed-in account" })
  list(@CurrentUser() user: PublicUser) {
    return this.bots.list(user.id);
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: "Create a bot account. It cannot sign in with a password." })
  create(@CurrentUser() user: PublicUser, @Body(new ZodValidationPipe(createBotSchema)) body: CreateBotInput) {
    return this.bots.create(user.id, body);
  }

  @Get(":id")
  @ApiOperation({ summary: "One bot, its token metadata, and its commands. Raw tokens are not included." })
  get(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(botParams)) params: { id: string }) {
    return this.bots.get(user.id, params.id);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(botParams)) params: { id: string },
    @Body(new ZodValidationPipe(updateBotSchema)) body: UpdateBotInput,
  ) {
    return this.bots.update(user.id, params.id, body);
  }

  @Delete(":id")
  remove(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(botParams)) params: { id: string }) {
    return this.bots.remove(user.id, params.id);
  }

  @Post(":id/tokens")
  @HttpCode(201)
  @ApiOperation({ summary: "Create a bot token. The raw token is returned once." })
  createToken(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(botParams)) params: { id: string },
    @Body(new ZodValidationPipe(createBotTokenSchema)) body: CreateBotTokenInput,
  ) {
    return this.bots.createToken(user.id, params.id, body);
  }

  @Delete(":id/tokens/:tokenId")
  revokeToken(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(tokenParams)) params: { id: string; tokenId: string },
  ) {
    return this.bots.revokeToken(user.id, params.id, params.tokenId);
  }

  @Get(":id/commands")
  commands(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(botParams)) params: { id: string }) {
    return this.bots.listCommands(user.id, params.id);
  }

  @Post(":id/commands")
  @HttpCode(201)
  createCommand(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(botParams)) params: { id: string },
    @Body(new ZodValidationPipe(createCommandSchema)) body: CreateCommandInput,
  ) {
    return this.bots.createCommand(user.id, params.id, body);
  }

  @Delete(":id/commands/:commandId")
  deleteCommand(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(commandParams)) params: { id: string; commandId: string },
  ) {
    return this.bots.deleteCommand(user.id, params.id, params.commandId);
  }
}

@ApiTags("bots")
@ApiCookieAuth()
@Controller()
export class CommunityBotsController {
  constructor(private readonly bots: BotsService) {}

  @Get("communities/:id/bots")
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: "Bots installed in this community" })
  installed(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.bots.listInstalled(user.id, params.id);
  }

  @Post("communities/:id/bots")
  @HttpCode(201)
  @UseGuards(AuthGuard, UserOnlyGuard)
  @ApiOperation({ summary: "Install a bot. Requires ManageCommunity. The bot joins as a normal member." })
  install(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(installBotSchema)) body: InstallBotInput,
  ) {
    return this.bots.install(user.id, params.id, body.botId);
  }

  @Delete("communities/:id/bots/:botId")
  @UseGuards(AuthGuard, UserOnlyGuard)
  uninstall(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(communityBotParams)) params: { id: string; botId: string },
  ) {
    return this.bots.uninstall(user.id, params.id, params.botId);
  }

  @Get("communities/:id/commands")
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: "Slash commands from bots installed in this community" })
  commands(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.bots.listCommunityCommands(user.id, params.id);
  }

  @Post("conversations/:id/commands")
  @HttpCode(201)
  @UseGuards(AuthGuard, UserOnlyGuard)
  @ApiOperation({ summary: "Invoke a slash command in a text channel. The bot reads it from the API." })
  invoke(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(invokeCommandSchema)) body: InvokeCommandInput,
  ) {
    return this.bots.invoke(user.id, params.id, body);
  }
}

@ApiTags("bots")
@Controller("bots/@me")
@UseGuards(AuthGuard)
export class BotSelfController {
  constructor(private readonly bots: BotsService) {}

  @Get("commands")
  @ApiOperation({ summary: "Commands for the authenticated bot" })
  commands(@CurrentUser() user: PublicUser) {
    return this.bots.commandsForBot(user.id);
  }

  @Get("interactions")
  @ApiOperation({ summary: "Pending slash commands for this bot. 7Chat does not call an external URL." })
  poll(@CurrentUser() user: PublicUser) {
    return this.bots.poll(user.id);
  }

  @Post("interactions/:id")
  @HttpCode(201)
  @ApiOperation({ summary: "Answer a pending slash command with a channel message" })
  respond(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(interactionParams)) params: { id: string },
    @Body(new ZodValidationPipe(respondInteractionSchema)) body: RespondInteractionInput,
  ) {
    return this.bots.respond(user.id, params.id, body);
  }
}
