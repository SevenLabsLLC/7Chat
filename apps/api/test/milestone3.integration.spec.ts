import "reflect-metadata";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { parseApiEnv } from "@7chat/config";
import { deliverMail, MAIL_QUEUE, outboxTransport } from "@7chat/mail";
import { Queue, Worker } from "bullmq";
import { io, type Socket } from "socket.io-client";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.factory";
import { PrismaService } from "../src/prisma/prisma.service";

const connection = {
  url: process.env.REDIS_URL ?? "redis://127.0.0.1:6379",
  maxRetriesPerRequest: null as null,
};

describe("milestone 3 mail and staff", () => {
  let app: INestApplication;
  let worker: Worker;
  let queue: Queue;
  const nonce = randomBytes(4).toString("hex");
  const email = `m3-${nonce}@example.com`;
  const username = `mail${nonce}`;
  const password = "correcthorse1";
  const nextPassword = "correcthorse2";

  beforeAll(async () => {
    execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], { stdio: "inherit", env: process.env });
    queue = new Queue(MAIL_QUEUE, { connection });
    await queue.obliterate({ force: true });
    app = await createApp(parseApiEnv());
    await app.init();
    const prisma = app.get(PrismaService);
    worker = new Worker(
      MAIL_QUEUE,
      async (job: { data: { id?: string } }) => {
        const id = job.data.id;
        if (!id) throw new Error("missing id");
        await deliverMail(
          {
            take: (mailId) => prisma.outboundEmail.findUnique({ where: { id: mailId } }),
            markSent: async (mailId, sentAt) => {
              await prisma.outboundEmail.update({ where: { id: mailId }, data: { sentAt } });
            },
          },
          outboxTransport,
          id,
        );
      },
      { connection },
    );
    await worker.waitUntilReady();
  });

  afterAll(async () => {
    await worker.close();
    await queue.close();
    const prisma = app.get(PrismaService);
    await prisma.outboundEmail.deleteMany({ where: { toAddress: { startsWith: "m3-" } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: "m3-" } } });
    await app.close();
  });

  function authed(token: string) {
    const header = `Bearer ${token}`;
    const call = request(app.getHttpServer());
    return {
      get: (url: string) => call.get(url).set("Authorization", header),
      post: (url: string) => call.post(url).set("Authorization", header),
    };
  }

  async function delivered(to: string, kind: string) {
    const prisma = app.get(PrismaService);
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const row = await prisma.outboundEmail.findFirst({
        where: { toAddress: to, kind, sentAt: { not: null } },
        orderBy: { createdAt: "desc" },
      });
      if (row) return row;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`No delivered ${kind} mail for ${to}`);
  }

  it("verifies email from the queued message and rejects a reused token", async () => {
    const server = app.getHttpServer();
    const registered = await request(server)
      .post("/api/v1/auth/register")
      .send({ email, username, password, displayName: "Mail User" })
      .expect(201);
    expect(registered.body.user.emailVerified).toBe(false);
    expect(registered.body.user.staff).toBe(false);
    const token = registered.body.sessionToken as string;

    await request(server).post("/api/v1/auth/email-verification/request").expect(401);
    await authed(token).post("/api/v1/auth/email-verification/request").expect(202);

    const mail = await delivered(email, "verification");
    expect(mail.kind).toBe("verification");
    expect(mail.textBody).toContain("/verify?token=");
    const verifyToken = tokenFrom(mail.textBody);

    await request(server).post("/api/v1/auth/email-verification/confirm").send({ token: verifyToken }).expect(200);
    const me = await authed(token).get("/api/v1/auth/me").expect(200);
    expect(me.body.user.emailVerified).toBe(true);
    await request(server).post("/api/v1/auth/email-verification/confirm").send({ token: verifyToken }).expect(400);
  });

  it("resets a password without revealing missing accounts and revokes old sessions", async () => {
    const server = app.getHttpServer();
    const before = await app.get(PrismaService).outboundEmail.count({ where: { toAddress: "missing-m3@example.com" } });
    await request(server).post("/api/v1/auth/password-reset/request").send({ email: "missing-m3@example.com" }).expect(202);
    const after = await app.get(PrismaService).outboundEmail.count({ where: { toAddress: "missing-m3@example.com" } });
    expect(after).toBe(before);

    const login = await request(server).post("/api/v1/auth/login").send({ identifier: email, password }).expect(200);
    const oldToken = login.body.sessionToken as string;
    await request(server).post("/api/v1/auth/password-reset/request").send({ email }).expect(202);
    const mail = await delivered(email, "password_reset");
    expect(mail.kind).toBe("password_reset");
    await request(server)
      .post("/api/v1/auth/password-reset/confirm")
      .send({ token: tokenFrom(mail.textBody), password: nextPassword })
      .expect(200);

    await authed(oldToken).get("/api/v1/auth/me").expect(401);
    await request(server).post("/api/v1/auth/login").send({ identifier: email, password }).expect(401);
    const again = await request(server)
      .post("/api/v1/auth/login")
      .send({ identifier: email, password: nextPassword })
      .expect(200);
    expect(again.body.user.email).toBe(email);
  });

  it("hides staff tools from members and lets staff revoke sessions", async () => {
    const server = app.getHttpServer();
    const login = await request(server)
      .post("/api/v1/auth/login")
      .send({ identifier: email, password: nextPassword })
      .expect(200);
    const token = login.body.sessionToken as string;
    await authed(token).get("/api/v1/admin/users").expect(403);
    await request(server).get("/api/v1/admin/users").expect(401);

    const prisma = app.get(PrismaService);
    await prisma.user.update({ where: { email }, data: { staff: true } });
    const users = await authed(token).get("/api/v1/admin/users").expect(200);
    const row = users.body.users.find((item: { email: string }) => item.email === email);
    expect(row.staff).toBe(true);
    expect(row.passwordHash).toBeUndefined();

    await authed(token).post("/api/v1/communities").send({ name: `Hall ${nonce}` }).expect(201);
    const communities = await authed(token).get("/api/v1/admin/communities").expect(200);
    expect(communities.body.communities.some((item: { name: string }) => item.name === `Hall ${nonce}`)).toBe(true);

    const revoked = await authed(token).post(`/api/v1/admin/users/${login.body.user.id}/revoke-sessions`).expect(200);
    expect(revoked.body.revoked).toBeGreaterThan(0);
    await authed(token).get("/api/v1/auth/me").expect(401);
  });
});

function tokenFrom(body: string): string {
  const match = body.match(/token=([A-Za-z0-9_-]+)/);
  if (!match?.[1]) throw new Error("Mail body did not include a token");
  return match[1];
}

const nonce = randomBytes(4).toString("hex");
const password = "correcthorse1";
const uploadDir = mkdtempSync(join(tmpdir(), "7chat-uploads-"));

describe("milestone 3 engagement", () => {
  let app: INestApplication;
  let server: Server;
  let baseUrl = "";
  const users: Record<"owner" | "member" | "outsider" | "pal", { token: string; id: string; username: string }> =
    {} as never;

  beforeAll(async () => {
    execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      stdio: "inherit",
      env: process.env,
    });
    app = await createApp(
      parseApiEnv({
        ...process.env,
        ATTACHMENT_MAX_BYTES: "64",
        UPLOAD_DIR: uploadDir,
        SEARCH_RATE_LIMIT_MAX: "12",
        UPLOAD_RATE_LIMIT_MAX: "20",
      }),
    );
    await app.listen(0, "127.0.0.1");
    server = app.getHttpServer() as Server;
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Test server did not bind a port");
    baseUrl = `http://127.0.0.1:${address.port}`;
    users.owner = await register("owner");
    users.member = await register("member");
    users.outsider = await register("outsider");
    users.pal = await register("pal");
  });

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    await prisma.user.deleteMany({ where: { email: { startsWith: "m3-" } } });
    await app.close();
  });

  it("authorizes attachments and does not serve another community's file", async () => {
    const community = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Files ${nonce}`, visibility: "private" })
      .expect(201);
    const communityId = community.body.community.id as string;
    const generalId = community.body.channels[0].conversationId as string;
    const invite = await authed(users.owner.token).post(`/api/v1/communities/${communityId}/invites`).send({}).expect(201);
    await authed(users.member.token).post(`/api/v1/invites/${invite.body.code}/join`).expect(201);

    const other = await authed(users.outsider.token)
      .post("/api/v1/communities")
      .send({ name: `Other ${nonce}`, visibility: "public" })
      .expect(201);
    expect(other.body.community.id).not.toBe(communityId);

    const secret = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels`)
      .send({ name: "vault", private: true })
      .expect(201);

    const uploaded = await request(server)
      .post(`/api/v1/conversations/${generalId}/attachments`)
      .set("Authorization", `Bearer ${users.owner.token}`)
      .attach("file", Buffer.from("hello attachment"), { filename: "note.txt", contentType: "text/plain" })
      .expect(201);
    expect(uploaded.body.scanStatus).toBe("not_scanned");
    expect(uploaded.body.contentType).toBe("text/plain");

    await authed(users.member.token).get(`/api/v1/attachments/${uploaded.body.id}`).expect(403);
    await authed(users.outsider.token).get(`/api/v1/attachments/${uploaded.body.id}`).expect(403);

    const message = await authed(users.owner.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: "see the file", attachmentIds: [uploaded.body.id] })
      .expect(201);
    expect(message.body.attachments).toHaveLength(1);

    const downloaded = await authed(users.member.token).get(`/api/v1/attachments/${uploaded.body.id}`).expect(200);
    expect(downloaded.text).toBe("hello attachment");
    expect(downloaded.headers["x-content-type-options"]).toBe("nosniff");

    await authed(users.outsider.token).get(`/api/v1/attachments/${uploaded.body.id}`).expect(403);

    const secretFile = await request(server)
      .post(`/api/v1/conversations/${secret.body.conversationId}/attachments`)
      .set("Authorization", `Bearer ${users.owner.token}`)
      .attach("file", Buffer.from("secret bytes"), { filename: "secret.txt", contentType: "text/plain" })
      .expect(201);
    const secretMessage = await authed(users.owner.token)
      .post(`/api/v1/conversations/${secret.body.conversationId}/messages`)
      .send({ content: "hidden file", attachmentIds: [secretFile.body.id] })
      .expect(201);
    expect(secretMessage.body.attachments[0].id).toBe(secretFile.body.id);
    await authed(users.member.token).get(`/api/v1/attachments/${secretFile.body.id}`).expect(403);

    await request(server)
      .post(`/api/v1/conversations/${generalId}/attachments`)
      .set("Authorization", `Bearer ${users.owner.token}`)
      .attach("file", Buffer.from("<html></html>"), { filename: "page.html", contentType: "text/html" })
      .expect(400);
    await request(server)
      .post(`/api/v1/conversations/${generalId}/attachments`)
      .set("Authorization", `Bearer ${users.owner.token}`)
      .attach("file", Buffer.alloc(80, 97), { filename: "big.txt", contentType: "text/plain" })
      .expect(400);
  });

  it("checks reaction permission and broadcasts the change", async () => {
    const community = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `React ${nonce}`, visibility: "public" })
      .expect(201);
    const communityId = community.body.community.id as string;
    const generalId = community.body.channels[0].conversationId as string;
    await authed(users.member.token).post(`/api/v1/communities/${communityId}/join`).expect(201);
    const posted = await authed(users.owner.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: "react to this" })
      .expect(201);

    const roles = await authed(users.owner.token).get(`/api/v1/communities/${communityId}/roles`).expect(200);
    const defaultRole = roles.body.roles.find((role: { isDefault: boolean }) => role.isDefault);
    const quiet = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels`)
      .send({ name: "quiet" })
      .expect(201);
    await authed(users.owner.token)
      .put(`/api/v1/communities/${communityId}/channels/${quiet.body.id}/overrides`)
      .send({
        overrides: [
          {
            targetType: "role",
            targetId: defaultRole.id,
            allow: ["ViewChannel", "ViewCommunity"],
            deny: ["SendMessages"],
          },
        ],
      })
      .expect(200);
    const quietMessage = await authed(users.owner.token)
      .post(`/api/v1/conversations/${quiet.body.conversationId}/messages`)
      .send({ content: "look only" })
      .expect(201);
    await authed(users.member.token).get(`/api/v1/conversations/${quiet.body.conversationId}/messages`).expect(200);
    await authed(users.member.token)
      .put(`/api/v1/conversations/${quiet.body.conversationId}/messages/${quietMessage.body.id}/reactions`)
      .send({ emoji: "👍" })
      .expect(403);

    const socket = await connectSocket(baseUrl, users.member.token);
    const heard = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("reaction event timed out")), 4000);
      socket.on("reaction:update", (payload: { messageId: string }) => {
        clearTimeout(timer);
        resolve(payload.messageId);
      });
    });
    const added = await authed(users.owner.token)
      .put(`/api/v1/conversations/${generalId}/messages/${posted.body.id}/reactions`)
      .send({ emoji: "👍" })
      .expect(200);
    expect(added.body.reactions).toEqual([{ emoji: "👍", count: 1, userIds: [users.owner.id] }]);
    await expect(heard).resolves.toBe(posted.body.id);
    socket.close();

    await authed(users.outsider.token)
      .put(`/api/v1/conversations/${generalId}/messages/${posted.body.id}/reactions`)
      .send({ emoji: "👍" })
      .expect(403);
    await authed(users.owner.token)
      .delete(`/api/v1/conversations/${generalId}/messages/${posted.body.id}/reactions`)
      .send({ emoji: "👍" })
      .expect(200);
    const after = await authed(users.member.token).get(`/api/v1/conversations/${generalId}/messages`).expect(200);
    const row = after.body.messages.find((message: { id: string }) => message.id === posted.body.id);
    expect(row.reactions).toEqual([]);
  });

  it("keeps thread membership and read state with the parent conversation", async () => {
    const community = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Threads ${nonce}`, visibility: "private" })
      .expect(201);
    const communityId = community.body.community.id as string;
    const generalId = community.body.channels[0].conversationId as string;
    const invite = await authed(users.owner.token).post(`/api/v1/communities/${communityId}/invites`).send({}).expect(201);
    await authed(users.member.token).post(`/api/v1/invites/${invite.body.code}/join`).expect(201);
    const secret = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels`)
      .send({ name: "sealed", private: true })
      .expect(201);
    const secretMessage = await authed(users.owner.token)
      .post(`/api/v1/conversations/${secret.body.conversationId}/messages`)
      .send({ content: "secret root" })
      .expect(201);
    const secretThread = await authed(users.owner.token)
      .post(`/api/v1/conversations/${secret.body.conversationId}/messages/${secretMessage.body.id}/threads`)
      .send({ content: "secret reply" })
      .expect(201);
    await authed(users.member.token).get(`/api/v1/conversations/${secretThread.body.threadId}/messages`).expect(403);
    await authed(users.member.token)
      .post(`/api/v1/conversations/${secretThread.body.threadId}/messages`)
      .send({ content: "nope" })
      .expect(403);
    await authed(users.outsider.token).get(`/api/v1/conversations/${secretThread.body.threadId}/messages`).expect(403);

    const root = await authed(users.owner.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: "thread root" })
      .expect(201);
    const thread = await authed(users.member.token)
      .post(`/api/v1/conversations/${generalId}/messages/${root.body.id}/threads`)
      .send({ content: "first reply" })
      .expect(201);
    const listed = await authed(users.owner.token).get(`/api/v1/conversations/${generalId}/threads`).expect(200);
    const summary = listed.body.threads.find((item: { id: string }) => item.id === thread.body.threadId);
    expect(summary.replyCount).toBe(1);
    expect(summary.unreadCount).toBe(1);
    const page = await authed(users.owner.token).get(`/api/v1/conversations/${generalId}/messages`).expect(200);
    const parent = page.body.messages.find((message: { id: string }) => message.id === root.body.id);
    expect(parent.thread.unreadCount).toBe(1);
    await authed(users.owner.token).post(`/api/v1/conversations/${thread.body.threadId}/read`).send({}).expect(201);
    const after = await authed(users.owner.token).get(`/api/v1/conversations/${generalId}/threads`).expect(200);
    expect(after.body.threads.find((item: { id: string }) => item.id === thread.body.threadId).unreadCount).toBe(0);

    const dm = await authed(users.owner.token)
      .post("/api/v1/conversations")
      .send({ kind: "dm", username: users.pal.username })
      .expect(201);
    const dmMessage = await authed(users.owner.token)
      .post(`/api/v1/conversations/${dm.body.id}/messages`)
      .send({ content: "dm root" })
      .expect(201);
    const dmThread = await authed(users.pal.token)
      .post(`/api/v1/conversations/${dm.body.id}/messages/${dmMessage.body.id}/threads`)
      .send({ content: "dm reply" })
      .expect(201);
    await authed(users.member.token).get(`/api/v1/conversations/${dmThread.body.threadId}/messages`).expect(403);
    const palRead = await authed(users.pal.token).get(`/api/v1/conversations/${dmThread.body.threadId}/messages`).expect(200);
    expect(palRead.body.messages[0].content).toBe("dm reply");
  });

  it("isolates search to conversations the caller can read", async () => {
    const community = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Search ${nonce}`, visibility: "private" })
      .expect(201);
    const communityId = community.body.community.id as string;
    const generalId = community.body.channels[0].conversationId as string;
    const invite = await authed(users.owner.token).post(`/api/v1/communities/${communityId}/invites`).send({}).expect(201);
    await authed(users.member.token).post(`/api/v1/invites/${invite.body.code}/join`).expect(201);
    const secret = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels`)
      .send({ name: "hidden", private: true })
      .expect(201);
    const token = `quorvex${nonce}`;
    await authed(users.owner.token)
      .post(`/api/v1/conversations/${secret.body.conversationId}/messages`)
      .send({ content: `secret ${token}` })
      .expect(201);
    await authed(users.member.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: `public ${token} lane` })
      .expect(201);

    const memberHits = await authed(users.member.token)
      .get(`/api/v1/search?q=${token}&communityId=${communityId}`)
      .expect(200);
    expect(memberHits.body.hits).toHaveLength(1);
    expect(memberHits.body.hits[0].message.content).toContain("public");
    expect(memberHits.body.hits.every((hit: { message: { content: string } }) => !hit.message.content.includes("secret"))).toBe(true);

    const ownerHits = await authed(users.owner.token)
      .get(`/api/v1/search?q=${token}&communityId=${communityId}`)
      .expect(200);
    expect(ownerHits.body.hits).toHaveLength(2);

    const outsiderHits = await authed(users.outsider.token).get(`/api/v1/search?q=${token}`).expect(200);
    expect(outsiderHits.body.hits).toHaveLength(0);
    await authed(users.outsider.token).get(`/api/v1/search?q=${token}&communityId=${communityId}`).expect(403);

    const dmWord = `dmquorvex${nonce}`;
    const dm = await authed(users.owner.token)
      .post("/api/v1/conversations")
      .send({ kind: "dm", username: users.pal.username })
      .expect(201);
    await authed(users.owner.token)
      .post(`/api/v1/conversations/${dm.body.id}/messages`)
      .send({ content: dmWord })
      .expect(201);
    const palHits = await authed(users.pal.token).get(`/api/v1/search?q=${dmWord}&scope=dm`).expect(200);
    expect(palHits.body.hits).toHaveLength(1);
    const memberDm = await authed(users.member.token).get(`/api/v1/search?q=${dmWord}&scope=dm`).expect(200);
    expect(memberDm.body.hits).toHaveLength(0);
  });

  it("creates notifications for mentions, replies, and friend requests, and honors mute", async () => {
    const community = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Notes ${nonce}`, visibility: "public" })
      .expect(201);
    const communityId = community.body.community.id as string;
    const generalId = community.body.channels[0].conversationId as string;
    const channelId = community.body.channels[0].id as string;
    await authed(users.member.token).post(`/api/v1/communities/${communityId}/join`).expect(201);
    await authed(users.member.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: `hello @${users.owner.username}` })
      .expect(201);
    const first = await authed(users.owner.token).get("/api/v1/notifications").expect(200);
    const mention = first.body.notifications.find((item: { kind: string; body: string }) => item.kind === "mention");
    expect(mention.body).toContain(`@${users.owner.username}`);
    expect(mention.channelId).toBe(channelId);

    const parent = await authed(users.owner.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: "a question" })
      .expect(201);
    await authed(users.member.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: "an answer", replyToId: parent.body.id })
      .expect(201);
    const replies = await authed(users.owner.token).get("/api/v1/notifications").expect(200);
    expect(replies.body.notifications.some((item: { kind: string; body: string }) => item.kind === "reply" && item.body.includes("an answer"))).toBe(true);

    await authed(users.owner.token).put(`/api/v1/conversations/${generalId}/mute`).send({ muted: true }).expect(200);
    await authed(users.member.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: `later @${users.owner.username} muted-word` })
      .expect(201);
    const muted = await authed(users.owner.token).get("/api/v1/notifications").expect(200);
    expect(muted.body.notifications.some((item: { body: string }) => item.body.includes("muted-word"))).toBe(false);

    await authed(users.outsider.token).post("/api/v1/friends/requests").send({ username: users.owner.username }).expect(201);
    const friends = await authed(users.owner.token).get("/api/v1/notifications").expect(200);
    expect(friends.body.notifications.some((item: { kind: string }) => item.kind === "friend_request")).toBe(true);

    const prefs = await authed(users.owner.token).get("/api/v1/notifications/preferences").expect(200);
    expect(prefs.body.email).toBe("not_implemented");
    expect(prefs.body.browserPush).toBe("not_implemented");
    expect(prefs.body.quietHoursEnforced).toBe(false);
  });

  it("restricts forum posts to people who can view the channel", async () => {
    const community = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Forum ${nonce}`, visibility: "private" })
      .expect(201);
    const communityId = community.body.community.id as string;
    const invite = await authed(users.owner.token).post(`/api/v1/communities/${communityId}/invites`).send({}).expect(201);
    await authed(users.member.token).post(`/api/v1/invites/${invite.body.code}/join`).expect(201);
    const forum = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels`)
      .send({ name: "ideas", type: "forum" })
      .expect(201);
    expect(forum.body.type).toBe("forum");
    const detail = await authed(users.member.token).get(`/api/v1/communities/${communityId}`).expect(200);
    expect(detail.body.channels.find((channel: { id: string }) => channel.id === forum.body.id).type).toBe("forum");

    await authed(users.member.token)
      .post(`/api/v1/conversations/${forum.body.conversationId}/messages`)
      .send({ content: "not a post" })
      .expect(400);
    const post = await authed(users.member.token)
      .post(`/api/v1/channels/${forum.body.id}/posts`)
      .send({ title: "Welcome", content: "First post" })
      .expect(201);
    const reply = await authed(users.owner.token)
      .post(`/api/v1/channels/${forum.body.id}/posts/${post.body.id}/replies`)
      .send({ content: "A reply" })
      .expect(201);
    expect(reply.body.replies).toHaveLength(1);
    const listed = await authed(users.member.token).get(`/api/v1/channels/${forum.body.id}/posts`).expect(200);
    expect(listed.body.posts).toHaveLength(1);

    const sealed = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels`)
      .send({ name: "staff-forum", type: "forum", private: true })
      .expect(201);
    await authed(users.member.token).get(`/api/v1/channels/${sealed.body.id}/posts`).expect(403);
    await authed(users.member.token)
      .post(`/api/v1/channels/${sealed.body.id}/posts`)
      .send({ title: "No", content: "Cannot post" })
      .expect(403);
    await authed(users.outsider.token).get(`/api/v1/channels/${forum.body.id}/posts`).expect(403);
  });

  it("enforces a single changeable vote until the poll is closed", async () => {
    const community = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Polls ${nonce}`, visibility: "public" })
      .expect(201);
    const communityId = community.body.community.id as string;
    const generalId = community.body.channels[0].conversationId as string;
    await authed(users.member.token).post(`/api/v1/communities/${communityId}/join`).expect(201);
    const pollMessage = await authed(users.owner.token)
      .post(`/api/v1/conversations/${generalId}/polls`)
      .send({ question: "Ship it?", options: ["Yes", "No"] })
      .expect(201);
    const poll = pollMessage.body.poll;
    expect(poll.voteChangeAllowed).toBe(true);
    const yes = poll.options.find((option: { label: string }) => option.label === "Yes");
    const no = poll.options.find((option: { label: string }) => option.label === "No");
    const first = await authed(users.member.token).post(`/api/v1/polls/${poll.id}/votes`).send({ optionId: yes.id }).expect(201);
    expect(first.body.myOptionId).toBe(yes.id);
    expect(first.body.options.find((option: { id: string }) => option.id === yes.id).count).toBe(1);
    const changed = await authed(users.member.token).post(`/api/v1/polls/${poll.id}/votes`).send({ optionId: no.id }).expect(201);
    expect(changed.body.myOptionId).toBe(no.id);
    expect(changed.body.options.find((option: { id: string }) => option.id === yes.id).count).toBe(0);
    expect(changed.body.options.find((option: { id: string }) => option.id === no.id).count).toBe(1);
    await authed(users.outsider.token).post(`/api/v1/polls/${poll.id}/votes`).send({ optionId: yes.id }).expect(403);
    await authed(users.owner.token).post(`/api/v1/polls/${poll.id}/close`).expect(201);
    await authed(users.member.token).post(`/api/v1/polls/${poll.id}/votes`).send({ optionId: yes.id }).expect(409);
    const page = await authed(users.owner.token).get(`/api/v1/conversations/${generalId}/messages`).expect(200);
    const stored = page.body.messages.find((message: { id: string }) => message.id === pollMessage.body.id);
    expect(stored.poll.closed).toBe(true);
  });

  it("saves bookmarks only for messages the caller can read", async () => {
    const community = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Marks ${nonce}`, visibility: "private" })
      .expect(201);
    const communityId = community.body.community.id as string;
    const generalId = community.body.channels[0].conversationId as string;
    const invite = await authed(users.owner.token).post(`/api/v1/communities/${communityId}/invites`).send({}).expect(201);
    await authed(users.member.token).post(`/api/v1/invites/${invite.body.code}/join`).expect(201);
    const visible = await authed(users.owner.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: `bookmark me ${nonce}` })
      .expect(201);
    await authed(users.member.token).put("/api/v1/bookmarks").send({ messageId: visible.body.id }).expect(200);
    const saved = await authed(users.member.token).get("/api/v1/bookmarks").expect(200);
    expect(saved.body.bookmarks.some((item: { message: { id: string } }) => item.message.id === visible.body.id)).toBe(true);
    const ownerSaved = await authed(users.owner.token).get("/api/v1/bookmarks").expect(200);
    expect(ownerSaved.body.bookmarks.some((item: { message: { id: string } }) => item.message.id === visible.body.id)).toBe(false);

    const secret = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels`)
      .send({ name: "private-notes", private: true })
      .expect(201);
    const hidden = await authed(users.owner.token)
      .post(`/api/v1/conversations/${secret.body.conversationId}/messages`)
      .send({ content: "do not save" })
      .expect(201);
    await authed(users.member.token).put("/api/v1/bookmarks").send({ messageId: hidden.body.id }).expect(403);
    await authed(users.member.token).delete(`/api/v1/bookmarks/${visible.body.id}`).expect(200);
    const empty = await authed(users.member.token).get("/api/v1/bookmarks").expect(200);
    expect(empty.body.bookmarks.some((item: { message: { id: string } }) => item.message.id === visible.body.id)).toBe(false);
  });

  async function register(label: string) {
    const username = `m3${label}${nonce}`.slice(0, 32);
    const response = await request(server)
      .post("/api/v1/auth/register")
      .send({
        email: `m3-${label}-${nonce}@example.com`,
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
      patch: (url: string) => call.patch(url).set("Authorization", header),
      put: (url: string) => call.put(url).set("Authorization", header),
      delete: (url: string) => call.delete(url).set("Authorization", header),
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
