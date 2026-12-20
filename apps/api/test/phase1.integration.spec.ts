import "reflect-metadata";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { Server } from "node:http";
import { parseApiEnv } from "@7chat/config";
import { io, type Socket } from "socket.io-client";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.factory";
import { PrismaService } from "../src/prisma/prisma.service";

const nonce = randomBytes(4).toString("hex");
const password = "correcthorse1";

describe("phase 1 authorization and session fixes", () => {
  let app: INestApplication;
  let server: Server;
  let baseUrl = "";
  const users: Record<"owner" | "member" | "guest", { token: string; id: string; username: string }> = {} as never;

  beforeAll(async () => {
    execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      stdio: "inherit",
      env: process.env,
    });
    app = await createApp(
      parseApiEnv({
        ...process.env,
        MODERATION_RATE_LIMIT_MAX: "200",
      }),
    );
    await app.listen(0, "127.0.0.1");
    server = app.getHttpServer() as Server;
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Test server did not bind a port");
    baseUrl = `http://127.0.0.1:${address.port}`;
    users.owner = await register("owner");
    users.member = await register("member");
    users.guest = await register("guest");
  });

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    await prisma.outboundEmail.deleteMany({ where: { toAddress: { startsWith: "p1-" } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: "p1-" } } });
    await app.close();
  });

  it("does not deliver a private-channel message to a member who cannot view it", async () => {
    const created = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Vault ${nonce}`, visibility: "private" })
      .expect(201);
    const communityId = created.body.community.id as string;
    const generalId = created.body.channels[0].conversationId as string;
    const secret = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels`)
      .send({ name: "secret", private: true })
      .expect(201);
    const secretId = secret.body.conversationId as string;

    const invite = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/invites`)
      .send({})
      .expect(201);
    await authed(users.member.token).post(`/api/v1/invites/${invite.body.code}/join`).expect(201);

    const memberSocket = await connectSocket(baseUrl, users.member.token);
    const ownerSocket = await connectSocket(baseUrl, users.owner.token);
    const leaked = waitForMessage(memberSocket, "classified", 1500);
    const heard = waitForMessage(ownerSocket, "classified", 4000);

    await authed(users.owner.token)
      .post(`/api/v1/conversations/${secretId}/messages`)
      .send({ content: "classified" })
      .expect(201);
    await expect(heard).resolves.toBe("classified");
    await expect(leaked).rejects.toThrow(/timed out/);

    const generalHeard = waitForMessage(memberSocket, "open line", 4000);
    await authed(users.owner.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: "open line" })
      .expect(201);
    await expect(generalHeard).resolves.toBe("open line");

    memberSocket.close();
    ownerSocket.close();
  });

  it("disconnects a socket when that session logs out", async () => {
    const socket = await connectSocket(baseUrl, users.owner.token);
    const closed = onceDisconnect(socket, 4000);
    await request(server).post("/api/v1/auth/logout").set("Authorization", `Bearer ${users.owner.token}`).expect(200);
    await expect(closed).resolves.toBe(true);
    const again = await request(server)
      .post("/api/v1/auth/login")
      .send({ identifier: users.owner.username, password })
      .expect(200);
    users.owner.token = again.body.sessionToken as string;
  });

  it("revokes live sockets when a password reset succeeds", async () => {
    const email = `p1-reset-${nonce}@example.com`;
    const registered = await request(server)
      .post("/api/v1/auth/register")
      .send({
        email,
        username: `reset${nonce}`.slice(0, 32),
        password,
        displayName: "Reset",
      })
      .expect(201);
    const token = registered.body.sessionToken as string;
    const socket = await connectSocket(baseUrl, token);
    const closed = onceDisconnect(socket, 4000);

    await request(server).post("/api/v1/auth/password-reset/request").send({ email }).expect(202);
    const prisma = app.get(PrismaService);
    const mail = await prisma.outboundEmail.findFirst({
      where: { toAddress: email, kind: "password_reset" },
      orderBy: { createdAt: "desc" },
    });
    if (!mail) throw new Error("Reset mail was not queued");
    const resetToken = tokenFrom(mail.textBody);
    await request(server)
      .post("/api/v1/auth/password-reset/confirm")
      .send({ token: resetToken, password: "correcthorse2" })
      .expect(200);
    await expect(closed).resolves.toBe(true);
    await request(server).get("/api/v1/auth/me").set("Authorization", `Bearer ${token}`).expect(401);
    await request(server)
      .post("/api/v1/auth/password-reset/confirm")
      .send({ token: resetToken, password: "correcthorse3" })
      .expect(400);
  });

  it("stops live channel messages after a kick", async () => {
    const created = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Kick ${nonce}`, visibility: "public" })
      .expect(201);
    const communityId = created.body.community.id as string;
    const conversationId = created.body.channels[0].conversationId as string;
    await authed(users.guest.token).post(`/api/v1/communities/${communityId}/join`).expect(201);

    const guestSocket = await connectSocket(baseUrl, users.guest.token);
    const before = waitForMessage(guestSocket, "before kick", 4000);
    await authed(users.owner.token)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .send({ content: "before kick" })
      .expect(201);
    await expect(before).resolves.toBe("before kick");

    await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/kicks`)
      .send({ userId: users.guest.id, reason: "phase 1" })
      .expect(200);

    const after = waitForMessage(guestSocket, "after kick", 1500);
    await authed(users.owner.token)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .send({ content: "after kick" })
      .expect(201);
    await expect(after).rejects.toThrow(/timed out/);
    guestSocket.close();
  });

  it("does not let two people consume the last invite use", async () => {
    const created = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Once ${nonce}`, visibility: "private" })
      .expect(201);
    const communityId = created.body.community.id as string;
    const invite = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/invites`)
      .send({ maxUses: 1 })
      .expect(201);
    const code = invite.body.code as string;
    await authed(users.member.token).post(`/api/v1/invites/${code}/join`).expect(201);
    await authed(users.guest.token).post(`/api/v1/invites/${code}/join`).expect(403);
  });

  async function register(label: string) {
    const username = `${label}${nonce}`.slice(0, 32);
    const response = await request(server)
      .post("/api/v1/auth/register")
      .send({
        email: `p1-${label}-${nonce}@example.com`,
        username,
        password,
        displayName: label,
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
    };
  }
});

function connectSocket(baseUrl: string, token: string) {
  return new Promise<Socket>((resolve, reject) => {
    const socket = io(baseUrl, {
      autoConnect: false,
      reconnection: false,
      transports: ["websocket"],
      auth: { token },
    });
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error("socket timed out"));
    }, 4000);
    socket.on("connect_error", (error) => {
      clearTimeout(timer);
      socket.close();
      reject(error);
    });
    socket.on("ready", () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.connect();
  });
}

function waitForMessage(socket: Socket, content: string, ms: number) {
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off("message:create", onMessage);
      reject(new Error("timed out"));
    }, ms);
    const onMessage = (payload: { message: { content: string | null } }) => {
      if (payload.message.content !== content) return;
      clearTimeout(timer);
      socket.off("message:create", onMessage);
      resolve(content);
    };
    socket.on("message:create", onMessage);
  });
}

function onceDisconnect(socket: Socket, ms: number) {
  return new Promise<boolean>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("socket stayed connected")), ms);
    socket.on("disconnect", () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

function tokenFrom(body: string): string {
  const match = /token=([^&\s]+)/.exec(body);
  if (!match?.[1]) throw new Error("mail body has no token");
  return decodeURIComponent(match[1]);
}
