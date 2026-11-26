import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { PublicUser } from "@7chat/types";
import {
  assignRolesSchema,
  createCategorySchema,
  createChannelSchema,
  createCommunitySchema,
  createInviteSchema,
  idParamSchema,
  replaceOverridesSchema,
  roleBodySchema,
  updateCategorySchema,
  updateChannelSchema,
  updateCommunitySchema,
  updateRoleSchema,
  type AssignRolesInput,
  type CreateChannelInput,
  type CreateCommunityInput,
  type CreateInviteInput,
  type ReplaceOverridesInput,
  type RoleBodyInput,
  type UpdateChannelInput,
  type UpdateCommunityInput,
  type UpdateRoleInput,
} from "@7chat/validation";
import type { Request } from "express";
import { z } from "zod";
import { MultipartUploads } from "../attachments/multipart";
import { AuthGuard } from "../auth/auth.guard";
import { UserOnlyGuard } from "../auth/user-only.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ImageMediaService } from "../media/image-media.service";
import { CommunitiesService } from "./communities.service";

const idSchema = z.string().min(1).max(40);
const channelParams = z.object({ id: idSchema, channelId: idSchema });
const categoryParams = z.object({ id: idSchema, categoryId: idSchema });
const roleParams = z.object({ id: idSchema, roleId: idSchema });
const memberParams = z.object({ id: idSchema, userId: idSchema });
const inviteParams = z.object({ id: idSchema, inviteId: idSchema });

@ApiTags("communities")
@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("communities")
export class CommunitiesController {
  constructor(
    private readonly communities: CommunitiesService,
    private readonly images: ImageMediaService,
    private readonly multipart: MultipartUploads,
  ) {}

  @Get()
  @ApiOperation({ summary: "Communities the caller belongs to" })
  mine(@CurrentUser() user: PublicUser) {
    return this.communities.listMine(user.id);
  }

  @Get("discover")
  @ApiOperation({ summary: "Public communities" })
  discover() {
    return this.communities.discover();
  }

  @Post()
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Create a community. The caller becomes the owner." })
  create(
    @CurrentUser() user: PublicUser,
    @Body(new ZodValidationPipe(createCommunitySchema)) body: CreateCommunityInput,
  ) {
    return this.communities.create(user.id, body);
  }

  @Get(":id")
  @ApiOperation({ summary: "Community, categories, and channels the caller can view" })
  get(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.communities.get(user.id, params.id);
  }

  @Patch(":id")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Update community profile fields" })
  update(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(updateCommunitySchema)) body: UpdateCommunityInput,
  ) {
    return this.communities.update(user.id, params.id, body);
  }

  @Delete(":id")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Delete a community. Owner only." })
  remove(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.communities.remove(user.id, params.id);
  }

  @Post(":id/icon")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Upload a community icon. Requires ManageCommunity. Re-encoded to WebP. Not malware-scanned." })
  async uploadIcon(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Req() req: Request,
  ) {
    await this.images.replaceCommunity(user.id, params.id, "icon", await this.multipart.read(req));
    return this.communities.get(user.id, params.id);
  }

  @Delete(":id/icon")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Remove a community icon. Requires ManageCommunity." })
  async clearIcon(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    await this.images.clearCommunity(user.id, params.id, "icon");
    return this.communities.get(user.id, params.id);
  }

  @Post(":id/banner")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Upload a community banner. Requires ManageCommunity. Re-encoded to WebP. Not malware-scanned." })
  async uploadBanner(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Req() req: Request,
  ) {
    await this.images.replaceCommunity(user.id, params.id, "banner", await this.multipart.read(req));
    return this.communities.get(user.id, params.id);
  }

  @Delete(":id/banner")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Remove a community banner. Requires ManageCommunity." })
  async clearBanner(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    await this.images.clearCommunity(user.id, params.id, "banner");
    return this.communities.get(user.id, params.id);
  }

  @Post(":id/join")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Join a public community" })
  join(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.communities.joinPublic(user.id, params.id);
  }

  @Post(":id/leave")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Leave a community. The owner cannot leave." })
  leave(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.communities.leave(user.id, params.id);
  }

  @Get(":id/members")
  @ApiOperation({ summary: "Members and their live presence" })
  members(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.communities.members(user.id, params.id);
  }

  @Put(":id/members/:userId/roles")
  @UseGuards(UserOnlyGuard)
  @ApiOperation({ summary: "Replace a member's custom roles" })
  assign(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(memberParams)) params: { id: string; userId: string },
    @Body(new ZodValidationPipe(assignRolesSchema)) body: AssignRolesInput,
  ) {
    return this.communities.assignRoles(user.id, params.id, params.userId, body);
  }

  @Post(":id/categories")
  @UseGuards(UserOnlyGuard)
  createCategory(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(createCategorySchema)) body: { name: string },
  ) {
    return this.communities.createCategory(user.id, params.id, body.name);
  }

  @Patch(":id/categories/:categoryId")
  @UseGuards(UserOnlyGuard)
  updateCategory(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(categoryParams)) params: { id: string; categoryId: string },
    @Body(new ZodValidationPipe(updateCategorySchema)) body: { name: string },
  ) {
    return this.communities.updateCategory(user.id, params.id, params.categoryId, body.name);
  }

  @Delete(":id/categories/:categoryId")
  @UseGuards(UserOnlyGuard)
  deleteCategory(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(categoryParams)) params: { id: string; categoryId: string },
  ) {
    return this.communities.deleteCategory(user.id, params.id, params.categoryId);
  }

  @Post(":id/channels")
  @UseGuards(UserOnlyGuard)
  createChannel(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(createChannelSchema)) body: CreateChannelInput,
  ) {
    return this.communities.createChannel(user.id, params.id, body);
  }

  @Patch(":id/channels/:channelId")
  @UseGuards(UserOnlyGuard)
  updateChannel(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(channelParams)) params: { id: string; channelId: string },
    @Body(new ZodValidationPipe(updateChannelSchema)) body: UpdateChannelInput,
  ) {
    return this.communities.updateChannel(user.id, params.id, params.channelId, body);
  }

  @Delete(":id/channels/:channelId")
  @UseGuards(UserOnlyGuard)
  deleteChannel(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(channelParams)) params: { id: string; channelId: string },
  ) {
    return this.communities.deleteChannel(user.id, params.id, params.channelId);
  }

  @Put(":id/channels/:channelId/overrides")
  @UseGuards(UserOnlyGuard)
  overrides(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(channelParams)) params: { id: string; channelId: string },
    @Body(new ZodValidationPipe(replaceOverridesSchema)) body: ReplaceOverridesInput,
  ) {
    return this.communities.replaceOverrides(user.id, params.id, params.channelId, body);
  }

  @Get(":id/roles")
  roles(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.communities.listRoles(user.id, params.id);
  }

  @Post(":id/roles")
  @UseGuards(UserOnlyGuard)
  createRole(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(roleBodySchema)) body: RoleBodyInput,
  ) {
    return this.communities.createRole(user.id, params.id, body);
  }

  @Patch(":id/roles/:roleId")
  @UseGuards(UserOnlyGuard)
  updateRole(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(roleParams)) params: { id: string; roleId: string },
    @Body(new ZodValidationPipe(updateRoleSchema)) body: UpdateRoleInput,
  ) {
    return this.communities.updateRole(user.id, params.id, params.roleId, body);
  }

  @Delete(":id/roles/:roleId")
  @UseGuards(UserOnlyGuard)
  deleteRole(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(roleParams)) params: { id: string; roleId: string },
  ) {
    return this.communities.deleteRole(user.id, params.id, params.roleId);
  }

  @Get(":id/invites")
  invites(@CurrentUser() user: PublicUser, @Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.communities.listInvites(user.id, params.id);
  }

  @Post(":id/invites")
  @UseGuards(UserOnlyGuard)
  createInvite(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(createInviteSchema)) body: CreateInviteInput,
  ) {
    return this.communities.createInvite(user.id, params.id, body);
  }

  @Delete(":id/invites/:inviteId")
  @UseGuards(UserOnlyGuard)
  revokeInvite(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(inviteParams)) params: { id: string; inviteId: string },
  ) {
    return this.communities.revokeInvite(user.id, params.id, params.inviteId);
  }
}
