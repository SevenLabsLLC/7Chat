import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import {
  createConversationSchema,
  createMessageSchema,
  editMessageSchema,
  idParamSchema,
  markReadSchema,
  markUnreadSchema,
  messageQuerySchema,
  muteSchema,
  type CreateConversationInput,
  type CreateMessageInput,
  type MessageQuery,
} from "@7chat/validation";
import { z } from "zod";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { MessagesService } from "./messages.service";

const messageParams = z.object({
  id: z.string().min(1).max(40),
  messageId: z.string().min(1).max(40),
});

@ApiTags("messages")
@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("conversations")
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get()
  @ApiOperation({ summary: "Direct messages and group conversations" })
  list(@CurrentUser() user: PublicUser) {
    return this.messages.listConversations(user.id);
  }

  @Post()
  @ApiOperation({ summary: "Open a direct message or create a group conversation" })
  open(
    @CurrentUser() user: PublicUser,
    @Body(new ZodValidationPipe(createConversationSchema)) body: CreateConversationInput,
  ) {
    return this.messages.open(user.id, body);
  }

  @Get(":id/messages")
  @ApiOperation({ summary: "Cursor page of messages, oldest to newest within the page" })
  page(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Query(new ZodValidationPipe(messageQuerySchema)) query: MessageQuery,
  ) {
    return this.messages.list(user.id, params.id, query);
  }

  @Post(":id/messages")
  @ApiOperation({ summary: "Send a message. Markdown is stored as source." })
  send(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(createMessageSchema)) body: CreateMessageInput,
  ) {
    return this.messages.create(user.id, params.id, body);
  }

  @Patch(":id/messages/:messageId")
  @ApiOperation({ summary: "Edit your own message" })
  edit(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(messageParams)) params: { id: string; messageId: string },
    @Body(new ZodValidationPipe(editMessageSchema)) body: { content: string },
  ) {
    return this.messages.edit(user.id, params.id, params.messageId, body.content);
  }

  @Delete(":id/messages/:messageId")
  @ApiOperation({ summary: "Delete your own message" })
  remove(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(messageParams)) params: { id: string; messageId: string },
  ) {
    return this.messages.remove(user.id, params.id, params.messageId);
  }

  @Put(":id/mute")
  @ApiOperation({ summary: "Mute or unmute mention and reply notifications for this conversation" })
  mute(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(muteSchema)) body: { muted: boolean },
  ) {
    return this.messages.setMuted(user.id, params.id, body.muted);
  }

  @Post(":id/read")
  @ApiOperation({ summary: "Mark a conversation read through a message, or the latest message" })
  read(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(markReadSchema)) body: { messageId?: string },
  ) {
    return this.messages.markRead(user.id, params.id, body.messageId);
  }

  @Post(":id/unread")
  @ApiOperation({ summary: "Mark a conversation unread from a message, or from the latest message" })
  unread(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(markUnreadSchema)) body: { messageId?: string },
  ) {
    return this.messages.markUnread(user.id, params.id, body.messageId);
  }

  @Get(":id/pins")
  @ApiOperation({ summary: "Pinned messages in a conversation the caller can read" })
  pins(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.messages.listPins(user.id, params.id);
  }

  @Put(":id/messages/:messageId/pin")
  @ApiOperation({ summary: "Pin a message. Direct and group members can pin. A channel requires ManageCommunity." })
  pin(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(messageParams)) params: { id: string; messageId: string },
  ) {
    return this.messages.pin(user.id, params.id, params.messageId);
  }

  @Delete(":id/messages/:messageId/pin")
  @ApiOperation({ summary: "Unpin a message" })
  unpin(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(messageParams)) params: { id: string; messageId: string },
  ) {
    return this.messages.unpin(user.id, params.id, params.messageId);
  }

  @Get(":id/mention-candidates")
  @ApiOperation({ summary: "People the caller can reach in this conversation, for mention autocomplete" })
  mentionCandidates(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
  ) {
    return this.messages.mentionCandidates(user.id, params.id);
  }

  @Get(":id")
  @ApiOperation({ summary: "One conversation the caller can read" })
  get(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.messages.get(user.id, params.id);
  }
}
