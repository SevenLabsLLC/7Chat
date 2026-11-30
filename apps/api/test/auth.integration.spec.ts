import "reflect-metadata";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { parseApiEnv } from "@7chat/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.factory";
import { AuthService } from "../src/auth/auth.service";
import { OidcFlowError } from "../src/auth/oidc-flow";
import { PrismaService } from "../src/prisma/prisma.service";

describe("auth integration", () => {
  let app: INestApplication;
  const nonce = randomBytes(4).toString("hex");
  const email = `m1-${nonce}@example.com`;
  const username = `user${nonce}`;
  const password = "correcthorse1";

  beforeAll(async () => {
    execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      stdio: "inherit",
      env: process.env,
    });
    app = await createApp(parseApiEnv());
    await app.init();
  });

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    await prisma.user.deleteMany({ where: { email: { startsWith: "m1-" } } });
    await app.close();
  });

  it("registers, reads the session, logs out, and logs in again", async () => {
    const server = app.getHttpServer();
    const agent = request.agent(server);

    const registered = await agent
      .post("/api/v1/auth/register")
      .send({ email, username, password, displayName: "Test User" })
      .expect(201);

    expect(registered.body.user.email).toBe(email);
    expect(registered.body.user.username).toBe(username);
    expect(registered.body.user.emailVerified).toBe(false);
    expect(registered.body.user.passwordHash).toBeUndefined();
    expect(registered.body.sessionToken).toEqual(expect.any(String));
    const setCookie = String(registered.headers["set-cookie"]);
    expect(setCookie).toMatch(/7chat_session=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).not.toMatch(/Secure/i);

    const me = await agent.get("/api/v1/auth/me").expect(200);
    expect(me.body.user.id).toBe(registered.body.user.id);

    await request(server).get("/api/v1/auth/me").expect(401);

    await request(server)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${registered.body.sessionToken}`)
      .expect(200);

    await agent.post("/api/v1/auth/logout").expect(200);
    await agent.get("/api/v1/auth/me").expect(401);
    await request(server)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${registered.body.sessionToken}`)
      .expect(401);

    const loggedIn = await request(server)
      .post("/api/v1/auth/login")
      .send({ identifier: username.toUpperCase(), password })
      .expect(200);
    expect(loggedIn.body.user.email).toBe(email);

    await request(server)
      .post("/api/v1/auth/login")
      .send({ identifier: email, password: "wrong-password1" })
      .expect(401);

    await request(server)
      .post("/api/v1/auth/register")
      .send({ email, username: `other${nonce}`, password })
      .expect(409);

    await request(server)
      .post("/api/v1/auth/register")
      .send({ email: "bad", username: "ab", password: "short" })
      .expect(400);

    await request(server).post("/api/v1/auth/totp/setup").expect(501);

    await request(server).get("/api/v1/auth/oidc").expect({ enabled: false });
    await request(server).get("/api/v1/auth/oidc/start").expect(404);
    await request(server).get("/api/v1/auth/oidc/callback").expect(404);

    const health = await request(server).get("/api/v1/health").expect(200);
    expect(health.body.checks.database).toBe("up");

    await request(server).get("/api/v1/health").set("Origin", "http://127.0.0.1:5173").expect(200);
    await request(server).get("/api/v1/health").set("Origin", "http://evil.example").expect(403);
  });

  it("links the existing account from a verified Seven Labs ID subject", async () => {
    const prisma = app.get(PrismaService);
    const auth = app.get(AuthService);
    const existing = await prisma.user.findUniqueOrThrow({ where: { email } });
    const beforeHash = existing.passwordHash;
    const beforeCount = await prisma.user.count();
    const issuer = "http://localhost:8080/realms/sevenlabs";
    const subject = `sub-${nonce}`;

    await expect(
      auth.signInWithOidc(
        { issuer, subject: `early-${nonce}`, email, emailVerified: false },
        {},
      ),
    ).rejects.toBeInstanceOf(OidcFlowError);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: existing.id } })).oidcSubject).toBeNull();

    const session = await auth.signInWithOidc({ issuer, subject, email, emailVerified: true }, { userAgent: "oidc-test" });
    expect(session.user.id).toBe(existing.id);
    expect(session.user.staff).toBe(false);

    const linked = await prisma.user.findUniqueOrThrow({ where: { id: existing.id } });
    expect(linked.oidcIssuer).toBe(issuer);
    expect(linked.oidcSubject).toBe(subject);
    expect(linked.passwordHash).toBe(beforeHash);
    expect(linked.staff).toBe(false);
    expect(linked.email).toBe(email);
    expect(await prisma.user.count()).toBe(beforeCount);

    const again = await auth.signInWithOidc(
      { issuer, subject, email: `renamed-${nonce}@example.com`, emailVerified: true },
      {},
    );
    expect(again.user.id).toBe(existing.id);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: existing.id } })).email).toBe(email);

    await expect(
      auth.signInWithOidc({ issuer, subject: `other-${nonce}`, email, emailVerified: true }, {}),
    ).rejects.toMatchObject({ code: "linked_elsewhere" });

    await expect(
      auth.signInWithOidc(
        { issuer, subject: `missing-${nonce}`, email: `missing-${nonce}@example.com`, emailVerified: true },
        {},
      ),
    ).rejects.toMatchObject({ code: "not_linked" });
    expect(await prisma.user.count()).toBe(beforeCount);
  });
});
