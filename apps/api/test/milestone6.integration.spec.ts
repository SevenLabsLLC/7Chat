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

describe("milestone 6 bots and webhooks", () => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  const users: Record<"owner" | "member" | "outsider", { token: string; id: string; username: string }> = {} as never;
  let communityId = "";
  let generalId = "";
  let generalChannelId = "";
  let privateConversationId = "";
  let botId = "";
  let botToken = "";
  let botUserId = "";
  let otherBotToken = "";

  beforeAll(async () => {
    execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      stdio: "inherit",
      env: process.env,
    });
    app = await createApp(
      parseApiEnv({
        ...process.env,
        WEBHOOK_RATE_LIMIT_MAX: "2",
        MESSAGE_RATE_LIMIT_MAX: "500",
      }),
    );
    await app.listen(0, "127.0.0.1");
    server = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
    users.owner = await register("owner");
    users.member = await register("member");
    users.outsider = await register("outsider");

    const community = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Bots ${nonce}`, visibility: "private" })
      .expect(201);
    communityId = community.body.community.id as string;
    generalId = community.body.channels[0].conversationId as string;
    generalChannelId = community.body.channels[0].id as string;
    const invite = await authed(users.owner.token).post(`/api/v1/communities/${communityId}/invites`).send({}).expect(201);
    await authed(users.member.token).post(`/api/v1/invites/${invite.body.code}/join`).expect(201);

    const hidden = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels`)
      .send({ name: "secret", private: true })
      .expect(201);
    privateConversationId = hidden.body.conversationId as string;

    const bot = await authed(users.owner.token)
      .post("/api/v1/developers/bots")
      .send({ name: "Helper", username: `m6${nonce}bot`, description: "Posts on request" })
      .expect(201);
    botId = bot.body.id as string;
    botUserId = bot.body.userId as string;
    const minted = await authed(users.owner.token).post(`/api/v1/developers/bots/${botId}/tokens`).send({ label: "ci" }).expect(201);
    botToken = minted.body.token as string;
    const other = await authed(users.owner.token)
      .post("/api/v1/developers/bots")
      .send({ name: "Other", username: `m6${nonce}other` })
      .expect(201);
    const otherToken = await authed(users.owner.token)
      .post(`/api/v1/developers/bots/${other.body.id}/tokens`)
      .send({})
      .expect(201);
    otherBotToken = otherToken.body.token as string;
    await authed(users.owner.token)
      .post(`/api/v1/developers/bots/${botId}/commands`)
      .send({ name: "Ping", description: "Say pong" })
      .expect(201);
    await authed(users.owner.token).post(`/api/v1/communities/${communityId}/bots`).send({ botId }).expect(201);
  });

  afterAll(async () => {
    const owners = await prisma.user.findMany({
      where: { email: { startsWith: `m6-${nonce}-` } },
      select: { id: true },
    });
    const bots = await prisma.bot.findMany({
      where: { ownerId: { in: owners.map((owner) => owner.id) } },
      select: { userId: true },
    });
    if (bots.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: bots.map((bot) => bot.userId) } } });
    }
    await prisma.user.deleteMany({ where: { email: { startsWith: `m6-${nonce}-` } } });
    await app.close();
  });

  it("shows a bot token once and rejects it after revoke", async () => {
    const detail = await authed(users.owner.token).get(`/api/v1/developers/bots/${botId}`).expect(200);
    expect(JSON.stringify(detail.body)).not.toContain(botToken);
    expect(detail.body.tokens.some((token: { label: string }) => token.label === "ci")).toBe(true);
    const me = await botAuth(botToken).get("/api/v1/auth/me").expect(200);
    expect(me.body.user.bot).toBe(true);
    expect(me.body.user.id).toBe(botUserId);
    const login = await request(server).post("/api/v1/auth/login").send({ identifier: `m6${nonce}bot`, password });
    expect(login.status).toBe(401);
    const spare = await authed(users.owner.token).post(`/api/v1/developers/bots/${botId}/tokens`).send({ label: "spare" }).expect(201);
    await authed(users.owner.token).delete(`/api/v1/developers/bots/${botId}/tokens/${spare.body.id}`).expect(200);
    await botAuth(spare.body.token as string).get("/api/v1/auth/me").expect(401);
  });

  it("lets an installed bot send where members can, and keeps a private channel closed", async () => {
    await authed(users.member.token).post(`/api/v1/communities/${communityId}/bots`).send({ botId }).expect(403);
    const sent = await botAuth(botToken)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: "hello from the bot" })
      .expect(201);
    expect(sent.body.author.bot).toBe(true);
    expect(sent.body.author.displayName).toBe("Helper");
    expect(sent.body.webhook).toBeNull();
    await botAuth(otherBotToken).post(`/api/v1/conversations/${generalId}/messages`).send({ content: "nope" }).expect(403);
    await botAuth(botToken).get(`/api/v1/conversations/${privateConversationId}/messages`).expect(403);
    const visible = await botAuth(botToken).get(`/api/v1/communities/${communityId}`).expect(200);
    expect(visible.body.channels.some((channel: { conversationId: string }) => channel.conversationId === privateConversationId)).toBe(false);
    const open = await authed(users.owner.token).post("/api/v1/communities").send({ name: `Public ${nonce}`, visibility: "public" }).expect(201);
    await botAuth(botToken).post(`/api/v1/communities/${open.body.community.id}/join`).expect(403);
    await authed(users.owner.token).delete(`/api/v1/communities/${open.body.community.id}`).expect(200);
  });

  it("refuses friend requests and direct messages with a bot", async () => {
    const friend = await authed(users.member.token).post("/api/v1/friends/requests").send({ username: `m6${nonce}bot` });
    expect(friend.status).toBe(400);
    expect(friend.body.message).toMatch(/bot/i);
    const dm = await authed(users.member.token).post("/api/v1/conversations").send({ kind: "dm", username: `m6${nonce}bot` });
    expect(dm.status).toBe(400);
    await botAuth(botToken).get("/api/v1/bots/@me/interactions").expect(200);
    await authed(users.owner.token).get("/api/v1/bots/@me/interactions").expect(403);
  });

  it("posts an incoming webhook, blocks a keyword, and rate limits that webhook", async () => {
    await authed(users.member.token)
      .post(`/api/v1/communities/${communityId}/channels/${generalChannelId}/webhooks`)
      .send({ name: "Builds" })
      .expect(403);
    const forum = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels`)
      .send({ name: "forum", type: "forum" })
      .expect(201);
    await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels/${forum.body.id}/webhooks`)
      .send({ name: "Nope" })
      .expect(400);
    const created = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels/${generalChannelId}/webhooks`)
      .send({ name: "Builds" })
      .expect(201);
    expect(created.body.token).toEqual(expect.any(String));
    expect(created.body.executePath).toBe(`/api/v1/webhooks/${created.body.id}/${created.body.token}`);
    const listed = await authed(users.owner.token).get(`/api/v1/communities/${communityId}/webhooks`).expect(200);
    expect(JSON.stringify(listed.body)).not.toContain(created.body.token);
    const posted = await request(server)
      .post(created.body.executePath)
      .send({ content: "build passed", displayName: "Build status" })
      .expect(201);
    expect(posted.body.webhook).toEqual({ id: created.body.id, name: "Build status" });
    expect(posted.body.author.displayName).toBe("Build status");
    await authed(users.owner.token)
      .patch(`/api/v1/conversations/${generalId}/messages/${posted.body.id}`)
      .send({ content: "changed" })
      .expect(400);
    await authed(users.owner.token).delete(`/api/v1/communities/${communityId}/webhooks/${created.body.id}`).expect(200);
    await request(server).post(created.body.executePath).send({ content: "after revoke" }).expect(404);

    const keywordHook = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels/${generalChannelId}/webhooks`)
      .send({ name: "Filter" })
      .expect(201);
    await request(server).post(`/api/v1/webhooks/${keywordHook.body.id}/${"a".repeat(43)}`).send({ content: "no" }).expect(404);
    await authed(users.owner.token).post(`/api/v1/communities/${communityId}/keywords`).send({ phrase: "forbiddenphrase" }).expect(201);
    const blocked = await request(server).post(keywordHook.body.executePath).send({ content: "this has forbiddenphrase in it" });
    expect(blocked.status).toBe(400);
    const page = await authed(users.member.token).get(`/api/v1/conversations/${generalId}/messages`).expect(200);
    expect(page.body.messages.some((message: { content: string | null }) => message.content?.includes("forbiddenphrase"))).toBe(false);

    const limited = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels/${generalChannelId}/webhooks`)
      .send({ name: "Limited" })
      .expect(201);
    await request(server).post(limited.body.executePath).send({ content: "one" }).expect(201);
    await request(server).post(limited.body.executePath).send({ content: "two" }).expect(201);
    const third = await request(server).post(limited.body.executePath).send({ content: "three" });
    expect(third.status).toBe(429);
  });

  it("runs a slash command when the bot polls and answers", async () => {
    await authed(users.owner.token)
      .post(`/api/v1/developers/bots/${botId}/commands`)
      .send({ name: "ping", description: "duplicate" })
      .expect(409);
    const outsider = await authed(users.outsider.token)
      .post(`/api/v1/conversations/${generalId}/commands`)
      .send({ name: "ping" });
    expect(outsider.status).toBe(403);
    const invoked = await authed(users.member.token)
      .post(`/api/v1/conversations/${generalId}/commands`)
      .send({ name: "Ping", argument: "there" })
      .expect(201);
    expect(invoked.body.commandName).toBe("ping");
    expect(invoked.body.argument).toBe("there");
    const plain = await authed(users.member.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: "/not-a-command" })
      .expect(201);
    expect(plain.body.content).toBe("/not-a-command");
    const pending = await botAuth(botToken).get("/api/v1/bots/@me/interactions").expect(200);
    expect(pending.body.interactions.some((row: { id: string }) => row.id === invoked.body.id)).toBe(true);
    const answered = await botAuth(botToken)
      .post(`/api/v1/bots/@me/interactions/${invoked.body.id}`)
      .send({ content: "pong" })
      .expect(201);
    expect(answered.body.message.content).toBe("pong");
    expect(answered.body.message.author.bot).toBe(true);
    const again = await botAuth(botToken)
      .post(`/api/v1/bots/@me/interactions/${invoked.body.id}`)
      .send({ content: "pong again" });
    expect(again.status).toBe(409);
    const dm = await authed(users.owner.token)
      .post("/api/v1/conversations")
      .send({ kind: "dm", username: users.member.username })
      .expect(201);
    await authed(users.owner.token).post(`/api/v1/conversations/${dm.body.id}/commands`).send({ name: "ping" }).expect(400);
  });

  async function register(role: string) {
    const response = await request(server)
      .post("/api/v1/auth/register")
      .send({
        email: `m6-${nonce}-${role}@example.com`,
        username: `m6${role}${nonce}`.slice(0, 32),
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
    return client(`Bearer ${token}`);
  }

  function botAuth(token: string) {
    return client(`Bot ${token}`);
  }

  function client(header: string) {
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
