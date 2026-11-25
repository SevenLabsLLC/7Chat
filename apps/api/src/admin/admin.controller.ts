import { Controller, Get, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { idParamSchema } from "@7chat/validation";
import { AuthGuard } from "../auth/auth.guard";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { AdminService } from "./admin.service";
import { StaffGuard } from "./staff.guard";

@ApiTags("admin")
@ApiCookieAuth()
@ApiBearerAuth()
@Controller("admin")
@UseGuards(AuthGuard, StaffGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get("users")
  @ApiOperation({ summary: "List recent accounts. Staff only. Password hashes are not included." })
  users() {
    return this.admin.users();
  }

  @Get("communities")
  @ApiOperation({ summary: "List recent communities. Staff only." })
  communities() {
    return this.admin.communities();
  }

  @Post("users/:id/revoke-sessions")
  @HttpCode(200)
  @ApiOperation({ summary: "Revoke every live session for an account. Staff only." })
  revoke(@Param(new ZodValidationPipe(idParamSchema)) params: { id: string }) {
    return this.admin.revokeSessions(params.id);
  }
}
