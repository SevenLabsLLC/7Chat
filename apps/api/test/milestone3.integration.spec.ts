import "reflect-metadata";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { parseApiEnv } from "@7chat/config";
import { deliverMail, MAIL_QUEUE, outboxTransport } from "@7chat/mail";
import { Queue, Worker } from "bullmq";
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
