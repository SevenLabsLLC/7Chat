import "reflect-metadata";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { Server } from "node:http";
import { parseApiEnv } from "@7chat/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.factory";
import { PrismaService } from "../src/prisma/prisma.service";

const nonce = randomBytes(4).toString("hex");
const password = "correcthorse1";

describe("milestone 5 moderation", () => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  const users: Record<
    "owner" | "mod" | "member" | "pal" | "guest" | "outsider" | "staff",
    { token: string; id: string; username: string }
  > = {} as never;
  let communityId = "";
  let generalId = "";
  let modRoleId = "";

  beforeAll(async () => {
    execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      stdio: "inherit",
      env: process.env,
    });
    app = await createApp(
      parseApiEnv({
        ...process.env,
        MODERATION_RATE_LIMIT_MAX: "200",
        REPORT_RATE_LIMIT_MAX: "50",
      }),
    );
    await app.listen(0, "127.0.0.1");
    server = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
    users.owner = await register("owner");
    users.mod = await register("mod");
    users.member = await register("member");
    users.pal = await register("pal");
    users.guest = await register("guest");
    users.outsider = await register("outsider");
    users.staff = await register("staff");
    await prisma.user.update({ where: { id: users.staff.id }, data: { staff: true } });

    const community = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Mod ${nonce}`, visibility: "private" })
      .expect(201);
    communityId = community.body.community.id as string;
    generalId = community.body.channels[0].conversationId as string;
    const invite = await authed(users.owner.token).post(`/api/v1/communities/${communityId}/invites`).send({}).expect(201);
    for (const person of [users.mod, users.member, users.pal, users.guest]) {
      await authed(person.token).post(`/api/v1/invites/${invite.body.code}/join`).expect(201);
    }
    const role = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/roles`)
      .send({
        name: "Moderators",
        allow: ["ViewCommunity", "ViewChannel", "SendMessages", "ModerateMembers", "ManageRoles", "ViewAuditLog"],
        deny: [],
      })
      .expect(201);
    modRoleId = role.body.id as string;
    await authed(users.owner.token)
      .put(`/api/v1/communities/${communityId}/members/${users.mod.id}/roles`)
      .send({ roleIds: [modRoleId] })
      .expect(200);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { startsWith: "m5-" } } });
    await app.close();
  });

  it("returns 403 when a member without ModerateMembers tries to moderate", async () => {
    const body = { userId: users.pal.id, reason: "no" };
    await authed(users.member.token).post(`/api/v1/communities/${communityId}/warnings`).send(body).expect(403);
    await authed(users.member.token)
      .post(`/api/v1/communities/${communityId}/timeouts`)
      .send({ ...body, until: future(60) })
      .expect(403);
    await authed(users.member.token).post(`/api/v1/communities/${communityId}/kicks`).send(body).expect(403);
    await authed(users.member.token).post(`/api/v1/communities/${communityId}/bans`).send(body).expect(403);
    await authed(users.member.token).get(`/api/v1/communities/${communityId}/audit`).expect(403);
    await authed(users.member.token).get("/api/v1/admin/reports").expect(403);
    await authed(users.member.token).get("/api/v1/admin/audit").expect(403);
  });

  it("does not let a moderator grant themselves a permission they lack", async () => {
    const boss = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/roles`)
      .send({ name: "Boss", allow: ["Administrator"], deny: [] })
      .expect(201);
    const assigned = await authed(users.mod.token)
      .put(`/api/v1/communities/${communityId}/members/${users.mod.id}/roles`)
      .send({ roleIds: [modRoleId, boss.body.id] });
    expect(assigned.status).toBe(403);
    const mine = await authed(users.mod.token).get(`/api/v1/communities/${communityId}`).expect(200);
    expect(mine.body.permissions).not.toContain("Administrator");
  });

  it("refuses kick and ban of the owner by a non-owner", async () => {
    const reason = { userId: users.owner.id, reason: "takeover" };
    const kick = await authed(users.mod.token).post(`/api/v1/communities/${communityId}/kicks`).send(reason).expect(403);
    const ban = await authed(users.mod.token).post(`/api/v1/communities/${communityId}/bans`).send(reason).expect(403);
    expect(kick.body.message).toMatch(/owner/i);
    expect(ban.body.message).toMatch(/owner/i);
    const members = await authed(users.owner.token).get(`/api/v1/communities/${communityId}/members`).expect(200);
    expect(members.body.members.some((member: { user: { id: string }; owner: boolean }) => member.owner && member.user.id === users.owner.id)).toBe(true);
    await authed(users.owner.token).post(`/api/v1/conversations/${generalId}/messages`).send({ content: "owner still here" }).expect(201);
  });

  it("enforces slow mode between messages on a text channel", async () => {
    const channel = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels`)
      .send({ name: "slow", type: "text" })
      .expect(201);
    await authed(users.member.token)
      .put(`/api/v1/communities/${communityId}/channels/${channel.body.id}/slow-mode`)
      .send({ seconds: 120 })
      .expect(403);
    await authed(users.mod.token)
      .put(`/api/v1/communities/${communityId}/channels/${channel.body.id}/slow-mode`)
      .send({ seconds: 120 })
      .expect(200);
    await authed(users.pal.token)
      .post(`/api/v1/conversations/${channel.body.conversationId}/messages`)
      .send({ content: "first in slow channel" })
      .expect(201);
    const blocked = await authed(users.pal.token)
      .post(`/api/v1/conversations/${channel.body.conversationId}/messages`)
      .send({ content: "too soon" })
      .expect(429);
    expect(blocked.body.message).toMatch(/slow mode/i);
    const audit = await authed(users.mod.token).get(`/api/v1/communities/${communityId}/audit`).expect(200);
    expect(audit.body.events.some((event: { action: string }) => event.action === "slow_mode_update")).toBe(true);
  });

  it("blocks a keyword, audits the attempt, and still accepts other text", async () => {
    await authed(users.mod.token)
      .post(`/api/v1/communities/${communityId}/keywords`)
      .send({ phrase: `blocked${nonce}` })
      .expect(201);
    const denied = await authed(users.pal.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: `please stop blocked${nonce} now` })
      .expect(400);
    expect(denied.body.message).toMatch(/keyword/i);
    await authed(users.pal.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: "this one is fine" })
      .expect(201);
    const audit = await authed(users.mod.token).get(`/api/v1/communities/${communityId}/audit`).expect(200);
    expect(audit.body.events.some((event: { action: string }) => event.action === "keyword_block")).toBe(true);
    expect(audit.body.events.some((event: { action: string }) => event.action === "keyword_add")).toBe(true);
  });

  it("lets the warned member read the warning", async () => {
    const warning = await authed(users.mod.token)
      .post(`/api/v1/communities/${communityId}/warnings`)
      .send({ userId: users.member.id, reason: "Be kind" })
      .expect(201);
    expect(warning.body.reason).toBe("Be kind");
    const mine = await authed(users.member.token).get("/api/v1/moderation/warnings").expect(200);
    expect(mine.body.warnings.some((item: { id: string; reason: string }) => item.id === warning.body.id && item.reason === "Be kind")).toBe(true);
    const audit = await authed(users.mod.token).get(`/api/v1/communities/${communityId}/audit`).expect(200);
    expect(audit.body.events.some((event: { action: string }) => event.action === "member_warn")).toBe(true);
  });

  it("stops a timed-out member from sending and records the timeout", async () => {
    await authed(users.member.token).post(`/api/v1/conversations/${generalId}/messages`).send({ content: "before timeout" }).expect(201);
    const until = future(3600);
    await authed(users.mod.token)
      .post(`/api/v1/communities/${communityId}/timeouts`)
      .send({ userId: users.member.id, reason: "Cool off", until })
      .expect(200);
    const denied = await authed(users.member.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: "during timeout" })
      .expect(403);
    expect(denied.body.message).toMatch(/timed out/i);
    await authed(users.mod.token)
      .post(`/api/v1/communities/${communityId}/timeouts`)
      .send({ userId: users.mod.id, reason: "no", until })
      .expect(403);
    const audit = await authed(users.mod.token).get(`/api/v1/communities/${communityId}/audit`).expect(200);
    expect(audit.body.events.some((event: { action: string; summary: string }) => event.action === "member_timeout" && event.summary.includes(users.member.username))).toBe(true);
  });

  it("removes a kicked member and lets them rejoin with an invite", async () => {
    await authed(users.mod.token)
      .post(`/api/v1/communities/${communityId}/kicks`)
      .send({ userId: users.guest.id, reason: "Step out" })
      .expect(200);
    await authed(users.guest.token).post(`/api/v1/conversations/${generalId}/messages`).send({ content: "still in?" }).expect(403);
    const invite = await authed(users.owner.token).post(`/api/v1/communities/${communityId}/invites`).send({}).expect(201);
    await authed(users.guest.token).post(`/api/v1/invites/${invite.body.code}/join`).expect(201);
    await authed(users.guest.token).post(`/api/v1/conversations/${generalId}/messages`).send({ content: "back" }).expect(201);
    const audit = await authed(users.mod.token).get(`/api/v1/communities/${communityId}/audit`).expect(200);
    expect(audit.body.events.some((event: { action: string }) => event.action === "member_kick")).toBe(true);
  });

  it("blocks rejoin after a ban until an appeal is accepted", async () => {
    await authed(users.mod.token)
      .post(`/api/v1/communities/${communityId}/bans`)
      .send({ userId: users.pal.id, reason: "Repeated disruption" })
      .expect(201);
    const invite = await authed(users.owner.token).post(`/api/v1/communities/${communityId}/invites`).send({}).expect(201);
    const blocked = await authed(users.pal.token).post(`/api/v1/invites/${invite.body.code}/join`).expect(403);
    expect(blocked.body.message).toMatch(/banned/i);
    const appeal = await authed(users.pal.token)
      .post(`/api/v1/communities/${communityId}/appeals`)
      .send({ body: "I will follow the rules" })
      .expect(201);
    await authed(users.pal.token)
      .post(`/api/v1/communities/${communityId}/appeals`)
      .send({ body: "second try" })
      .expect(409);
    const accepted = await authed(users.mod.token)
      .post(`/api/v1/communities/${communityId}/appeals/${appeal.body.id}/accept`)
      .expect(200);
    expect(accepted.body.status).toBe("accepted");
    const again = await authed(users.owner.token).post(`/api/v1/communities/${communityId}/invites`).send({}).expect(201);
    await authed(users.pal.token).post(`/api/v1/invites/${again.body.code}/join`).expect(201);
    const audit = await authed(users.mod.token).get(`/api/v1/communities/${communityId}/audit`).expect(200);
    const actions = audit.body.events.map((event: { action: string }) => event.action);
    expect(actions).toContain("member_ban");
    expect(actions).toContain("ban_appeal_submit");
    expect(actions).toContain("ban_appeal_accept");
    expect(actions).toContain("ban_rejoin_blocked");
  });

  it("lets a member file a report that staff can review, and staff can read the audit list", async () => {
    const sent = await authed(users.owner.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: "report this please" })
      .expect(201);
    const report = await authed(users.guest.token)
      .post("/api/v1/reports")
      .send({ targetType: "message", messageId: sent.body.id, reason: "Needs a look" })
      .expect(201);
    expect(report.body.status).toBe("open");
    const queue = await authed(users.staff.token).get("/api/v1/admin/reports").expect(200);
    expect(queue.body.reports.some((item: { id: string }) => item.id === report.body.id)).toBe(true);
    const reviewed = await authed(users.staff.token).post(`/api/v1/admin/reports/${report.body.id}/review`).expect(200);
    expect(reviewed.body.status).toBe("reviewed");
    const userReport = await authed(users.guest.token)
      .post("/api/v1/reports")
      .send({ targetType: "user", userId: users.outsider.id, communityId, reason: "Outside behavior" })
      .expect(201);
    expect(userReport.body.targetType).toBe("user");
    const audit = await authed(users.staff.token).get("/api/v1/admin/audit").expect(200);
    const actions = audit.body.events.map((event: { action: string }) => event.action);
    expect(actions).toContain("report_create");
    expect(actions).toContain("report_review");
    expect(actions).toContain("member_timeout");
    await authed(users.outsider.token).get("/api/v1/admin/audit").expect(403);
  });

  async function register(role: string) {
    const response = await request(server)
      .post("/api/v1/auth/register")
      .send({
        email: `m5-${role}-${nonce}@example.com`,
        username: `m5${role}${nonce}`.slice(0, 32),
        password,
        displayName: role,
      })
      .expect(201);
    return {
      token: response.body.sessionToken as string,
      id: response.body.user.id as string,
      username: response.body.user.username as string,
    };
  }

  function authed(token: string) {
    const header = `Bearer ${token}`;
    const call = request(server);
    return {
      get: (url: string) => call.get(url).set("Authorization", header),
      post: (url: string) => call.post(url).set("Authorization", header),
      patch: (url: string) => call.patch(url).set("Authorization", header),
      put: (url: string) => call.put(url).set("Authorization", header),
      delete: (url: string) => call.delete(url).set("Authorization", header),
    };
  }
});

function future(seconds: number): string {
  return new Date(Date.now() + seconds * 1000).toISOString();
}
