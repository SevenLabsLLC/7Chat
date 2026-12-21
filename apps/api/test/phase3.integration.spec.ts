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

describe("phase 3 messaging and social gaps", () => {
  let app: INestApplication;
  let server: Server;
  const users: Record<"owner" | "member" | "guest", { token: string; id: string; username: string }> = {} as never;

  beforeAll(async () => {
    execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      stdio: "inherit",
      env: process.env,
    });
    app = await createApp(parseApiEnv());
    await app.listen(0, "127.0.0.1");
    server = app.getHttpServer() as Server;
    users.owner = await register("owner");
    users.member = await register("member");
    users.guest = await register("guest");
  });

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    await prisma.user.deleteMany({ where: { email: { startsWith: "p3-" } } });
    await app.close();
  });

  it("pins a channel message for a manager and refuses a member without ManageCommunity", async () => {
    const created = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Pins ${nonce}`, visibility: "private" })
      .expect(201);
    const communityId = created.body.community.id as string;
    const conversationId = created.body.channels[0].conversationId as string;
    const invite = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/invites`)
      .send({})
      .expect(201);
    await authed(users.member.token).post(`/api/v1/invites/${invite.body.code}/join`).expect(201);

    const sent = await authed(users.owner.token)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .send({ content: "pin me" })
      .expect(201);
    const messageId = sent.body.id as string;
    expect(sent.body.pinned).toBe(false);

    await authed(users.member.token)
      .put(`/api/v1/conversations/${conversationId}/messages/${messageId}/pin`)
      .expect(403);

    const pinned = await authed(users.owner.token)
      .put(`/api/v1/conversations/${conversationId}/messages/${messageId}/pin`)
      .expect(200);
    expect(pinned.body.pinned).toBe(true);

    const listed = await authed(users.member.token).get(`/api/v1/conversations/${conversationId}/pins`).expect(200);
    expect(listed.body.messages.map((item: { id: string }) => item.id)).toEqual([messageId]);

    await authed(users.guest.token).get(`/api/v1/conversations/${conversationId}/pins`).expect(403);

    await authed(users.owner.token)
      .delete(`/api/v1/conversations/${conversationId}/messages/${messageId}`)
      .expect(200);
    const afterDelete = await authed(users.owner.token).get(`/api/v1/conversations/${conversationId}/pins`).expect(200);
    expect(afterDelete.body.messages).toEqual([]);
  });

  it("lets either direct-message member pin, jump around a message, and mark unread", async () => {
    const opened = await authed(users.owner.token)
      .post("/api/v1/conversations")
      .send({ kind: "dm", username: users.member.username })
      .expect(201);
    const conversationId = opened.body.id as string;
    expect(opened.body.canPin).toBe(true);

    const ids: string[] = [];
    for (let index = 0; index < 8; index += 1) {
      const sent = await authed(index % 2 === 0 ? users.owner.token : users.member.token)
        .post(`/api/v1/conversations/${conversationId}/messages`)
        .send({ content: `jump ${index}` })
        .expect(201);
      ids.push(sent.body.id as string);
    }
    const target = ids[3] as string;

    const around = await authed(users.member.token)
      .get(`/api/v1/conversations/${conversationId}/messages?around=${target}&limit=5`)
      .expect(200);
    expect(around.body.messages.some((item: { id: string }) => item.id === target)).toBe(true);
    expect(around.body.messages.length).toBeLessThanOrEqual(5);

    await authed(users.guest.token)
      .get(`/api/v1/conversations/${conversationId}/messages?around=${target}`)
      .expect(403);

    const pinned = await authed(users.member.token)
      .put(`/api/v1/conversations/${conversationId}/messages/${target}/pin`)
      .expect(200);
    expect(pinned.body.pinned).toBe(true);

    await authed(users.member.token).post(`/api/v1/conversations/${conversationId}/read`).send({}).expect(201);
    const read = await authed(users.member.token).get(`/api/v1/conversations/${conversationId}`).expect(200);
    expect(read.body.unreadCount).toBe(0);

    await authed(users.member.token)
      .post(`/api/v1/conversations/${conversationId}/unread`)
      .send({ messageId: ids[6] })
      .expect(201);
    const unread = await authed(users.member.token).get(`/api/v1/conversations/${conversationId}`).expect(200);
    expect(unread.body.unreadCount).toBeGreaterThan(0);

    await authed(users.owner.token)
      .get(`/api/v1/conversations/${conversationId}/messages?around=${target}&cursor=${ids[0]}`)
      .expect(400);
  });

  async function register(label: string) {
    const username = `p3${label}${nonce}`.slice(0, 32);
    const response = await request(server)
      .post("/api/v1/auth/register")
      .send({
        email: `p3-${label}-${nonce}@example.com`,
        username,
        password,
        displayName: label,
      })
      .expect(201);
    return {
      token: response.body.sessionToken as string,
      id: response.body.user.id as string,
      username,
    };
  }

  function authed(token: string) {
    const header = `Bearer ${token}`;
    const call = request(server);
    return {
      get: (url: string) => call.get(url).set("Authorization", header),
      post: (url: string) => call.post(url).set("Authorization", header),
      put: (url: string) => call.put(url).set("Authorization", header),
      delete: (url: string) => call.delete(url).set("Authorization", header),
    };
  }
});
