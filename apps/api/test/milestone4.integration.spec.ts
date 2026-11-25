import "reflect-metadata";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { Server } from "node:http";
import { parseApiEnv } from "@7chat/config";
import { TokenVerifier } from "livekit-server-sdk";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.factory";
import { PrismaService } from "../src/prisma/prisma.service";

const nonce = randomBytes(4).toString("hex");
const password = "correcthorse1";
const livekitKey = "devkey";
const livekitSecret = "milestone4-test-secret-not-for-clients";
const livekitUrl = "ws://127.0.0.1:7880";

describe("milestone 4 voice tokens", () => {
  let app: INestApplication;
  let server: Server;
  const users: Record<"owner" | "member" | "outsider" | "pal" | "limited", { token: string; id: string; username: string }> =
    {} as never;

  beforeAll(async () => {
    execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      stdio: "inherit",
      env: process.env,
    });
    app = await createApp(
      parseApiEnv({
        ...process.env,
        LIVEKIT_URL: livekitUrl,
        LIVEKIT_API_KEY: livekitKey,
        LIVEKIT_API_SECRET: livekitSecret,
        LIVEKIT_TOKEN_TTL_SECONDS: "600",
        VOICE_TOKEN_RATE_LIMIT_MAX: "8",
        VOICE_TOKEN_RATE_LIMIT_WINDOW_SECONDS: "60",
      }),
    );
    await app.listen(0, "127.0.0.1");
    server = app.getHttpServer() as Server;
    users.owner = await register("owner");
    users.member = await register("member");
    users.outsider = await register("outsider");
    users.pal = await register("pal");
    users.limited = await register("limited");
  });

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    await prisma.user.deleteMany({ where: { email: { startsWith: "m4-" } } });
    await app.close();
  });

  it("gives a member a room token and refuses non-members, hidden channels, and dead sessions", async () => {
    const community = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Voice ${nonce}`, visibility: "private" })
      .expect(201);
    const communityId = community.body.community.id as string;
    const invite = await authed(users.owner.token).post(`/api/v1/communities/${communityId}/invites`).send({}).expect(201);
    await authed(users.member.token).post(`/api/v1/invites/${invite.body.code}/join`).expect(201);

    const voice = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels`)
      .send({ name: "lounge", type: "voice" })
      .expect(201);
    expect(voice.body.type).toBe("voice");

    const text = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels`)
      .send({ name: "notes", type: "text" })
      .expect(201);
    await authed(users.owner.token).post(`/api/v1/channels/${text.body.id}/voice/token`).expect(400);

    await request(server).post(`/api/v1/channels/${voice.body.id}/voice/token`).expect(401);
    await authed(users.outsider.token).post(`/api/v1/channels/${voice.body.id}/voice/token`).expect(403);

    const issued = await authed(users.member.token).post(`/api/v1/channels/${voice.body.id}/voice/token`).expect(201);
    expect(issued.body.url).toBe(livekitUrl);
    expect(issued.body.room).toBe(`ch-${voice.body.id}`);
    expect(issued.body.identity).toBe(users.member.id);
    expect(issued.body.kind).toBe("channel");
    expect(JSON.stringify(issued.body)).not.toContain(livekitSecret);
    expect(issued.body.apiSecret).toBeUndefined();
    expect(issued.body.apiKey).toBeUndefined();

    const claims = await new TokenVerifier(livekitKey, livekitSecret).verify(issued.body.token as string);
    expect(claims.sub).toBe(users.member.id);
    expect(claims.iss).toBe(livekitKey);
    expect(claims.video?.room).toBe(`ch-${voice.body.id}`);
    expect(claims.video?.roomJoin).toBe(true);
    expect(claims.video?.canPublish).toBe(true);
    expect(claims.video?.canSubscribe).toBe(true);
    expect(claims.video?.roomAdmin).toBeUndefined();

    const roster = await authed(users.member.token).get(`/api/v1/channels/${voice.body.id}/voice`).expect(200);
    expect(roster.body.participants.map((person: { userId: string }) => person.userId)).toContain(users.member.id);
    await authed(users.outsider.token).get(`/api/v1/channels/${voice.body.id}/voice`).expect(403);

    await authed(users.member.token)
      .patch(`/api/v1/channels/${voice.body.id}/voice/state`)
      .send({ microphone: false, camera: true })
      .expect(200);
    const updated = await authed(users.owner.token).get(`/api/v1/channels/${voice.body.id}/voice`).expect(200);
    const member = updated.body.participants.find((person: { userId: string }) => person.userId === users.member.id);
    expect(member.microphone).toBe(false);
    expect(member.camera).toBe(true);

    await authed(users.member.token).post(`/api/v1/channels/${voice.body.id}/voice/heartbeat`).expect(201);
    await authed(users.member.token).post(`/api/v1/channels/${voice.body.id}/voice/leave`).expect(201);
    const empty = await authed(users.owner.token).get(`/api/v1/channels/${voice.body.id}/voice`).expect(200);
    expect(empty.body.participants).toEqual([]);
    await authed(users.member.token).post(`/api/v1/channels/${voice.body.id}/voice/heartbeat`).expect(404);

    await authed(users.member.token)
      .post(`/api/v1/conversations/${voice.body.conversationId}/messages`)
      .send({ content: "this is not a text channel" })
      .expect(400);

    const hidden = await authed(users.owner.token)
      .post(`/api/v1/communities/${communityId}/channels`)
      .send({ name: "quiet-voice", type: "voice", private: true })
      .expect(201);
    await authed(users.member.token).post(`/api/v1/channels/${hidden.body.id}/voice/token`).expect(403);
    const ownerToken = await authed(users.owner.token).post(`/api/v1/channels/${hidden.body.id}/voice/token`).expect(201);
    expect(ownerToken.body.room).toBe(`ch-${hidden.body.id}`);
    const communityVoice = await authed(users.member.token).get(`/api/v1/communities/${communityId}/voice`).expect(200);
    const visibleIds = communityVoice.body.channels.map((channel: { channelId: string }) => channel.channelId);
    expect(visibleIds).toContain(voice.body.id);
    expect(visibleIds).not.toContain(hidden.body.id);

    const dropped = await register("dropped");
    await authed(dropped.token).post(`/api/v1/auth/logout`).expect(200);
    await authed(dropped.token).post(`/api/v1/channels/${voice.body.id}/voice/token`).expect(401);
    await authed(dropped.token).get("/api/v1/auth/me").expect(401);
  });

  it("uses the same token path for direct and group calls, and a block stops a direct call", async () => {
    const dm = await authed(users.owner.token)
      .post("/api/v1/conversations")
      .send({ kind: "dm", username: users.pal.username })
      .expect(201);
    await authed(users.outsider.token).post(`/api/v1/conversations/${dm.body.id}/call/token`).expect(403);
    const call = await authed(users.pal.token).post(`/api/v1/conversations/${dm.body.id}/call/token`).expect(201);
    expect(call.body.kind).toBe("dm");
    expect(call.body.room).toBe(`cv-${dm.body.id}`);
    expect(JSON.stringify(call.body)).not.toContain(livekitSecret);
    const dmClaims = await new TokenVerifier(livekitKey, livekitSecret).verify(call.body.token as string);
    expect(dmClaims.sub).toBe(users.pal.id);
    expect(dmClaims.video?.room).toBe(`cv-${dm.body.id}`);

    await authed(users.owner.token).post("/api/v1/friends/blocks").send({ username: users.pal.username }).expect(201);
    await authed(users.pal.token).post(`/api/v1/conversations/${dm.body.id}/call/token`).expect(403);
    await authed(users.owner.token).delete(`/api/v1/friends/blocks/${users.pal.id}`).expect(200);

    const group = await authed(users.owner.token)
      .post("/api/v1/conversations")
      .send({ kind: "group", usernames: [users.member.username, users.pal.username], name: "table" })
      .expect(201);
    await authed(users.outsider.token).post(`/api/v1/conversations/${group.body.id}/call/token`).expect(403);
    const groupCall = await authed(users.member.token).post(`/api/v1/conversations/${group.body.id}/call/token`).expect(201);
    expect(groupCall.body.kind).toBe("group");
    expect(groupCall.body.room).toBe(`cv-${group.body.id}`);
    await authed(users.member.token).post(`/api/v1/conversations/${group.body.id}/call/leave`).expect(201);
  });

  it("rate limits token requests and refuses to mint when LiveKit is not configured", async () => {
    const community = await authed(users.limited.token)
      .post("/api/v1/communities")
      .send({ name: `Limit ${nonce}`, visibility: "public" })
      .expect(201);
    const voice = await authed(users.limited.token)
      .post(`/api/v1/communities/${community.body.community.id}/channels`)
      .send({ name: "booth", type: "voice" })
      .expect(201);

    await authed(users.owner.token).post(`/api/v1/communities/${community.body.community.id}/join`).expect(201);

    let limited: request.Response | undefined;
    for (let attempt = 0; attempt < 9; attempt += 1) {
      const response = await authed(users.limited.token).post(`/api/v1/channels/${voice.body.id}/voice/token`);
      if (response.status === 429) {
        limited = response;
        break;
      }
      expect(response.status).toBe(201);
    }
    expect(limited?.status).toBe(429);
    expect(limited?.headers["retry-after"]).toBe("60");

    const bare = await createApp(
      parseApiEnv({
        ...process.env,
        LIVEKIT_API_KEY: "",
        LIVEKIT_API_SECRET: "",
      }),
    );
    await bare.listen(0, "127.0.0.1");
    const bareServer = bare.getHttpServer() as Server;
    const missing = await request(bareServer)
      .post(`/api/v1/channels/${voice.body.id}/voice/token`)
      .set("Authorization", `Bearer ${users.owner.token}`)
      .expect(503);
    expect(missing.body.message).toMatch(/not configured/i);
    await bare.close();
  });

  async function register(role: string) {
    const response = await request(server)
      .post("/api/v1/auth/register")
      .send({
        email: `m4-${role}-${nonce}@example.com`,
        username: `m4${role}${nonce}`.slice(0, 32),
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
