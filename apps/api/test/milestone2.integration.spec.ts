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

describe("milestone 2 communities and text", () => {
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
    app = await createApp(parseApiEnv());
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
    await prisma.user.deleteMany({ where: { email: { startsWith: "m2-" } } });
    await app.close();
  });

  it("isolates communities and enforces channel and role permissions", async () => {
    const created = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `North ${nonce}`, description: "A private room", visibility: "private" })
      .expect(201);
    const communityId = created.body.community.id as string;
    const generalId = created.body.channels[0].conversationId as string;
    expect(created.body.community.ownerId).toBe(users.owner.id);
    expect(created.body.permissions).toContain("ManageRoles");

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
    await authed(users.outsider.token).post(`/api/v1/communities/${communityId}/join`).expect(403);

    await authed(users.outsider.token).get(`/api/v1/communities/${communityId}`).expect(403);
    await authed(users.outsider.token).get(`/api/v1/conversations/${generalId}/messages`).expect(403);
    await authed(users.outsider.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: "nope" })
      .expect(403);

    const generalPeople = await authed(users.member.token)
      .get(`/api/v1/conversations/${generalId}/mention-candidates`)
      .expect(200);
    const generalNames = generalPeople.body.people.map((person: { username: string }) => person.username);
    expect(generalNames).toContain(users.owner.username);
    expect(generalNames).toContain(users.member.username);
    expect(generalNames).not.toContain(users.outsider.username);

    const secretPeople = await authed(users.owner.token)
      .get(`/api/v1/conversations/${secretId}/mention-candidates`)
      .expect(200);
    const secretNames = secretPeople.body.people.map((person: { username: string }) => person.username);
    expect(secretNames).toContain(users.owner.username);
    expect(secretNames).not.toContain(users.member.username);
    await authed(users.member.token).get(`/api/v1/conversations/${secretId}/mention-candidates`).expect(403);
    await authed(users.outsider.token).get(`/api/v1/conversations/${generalId}/mention-candidates`).expect(403);

    await authed(users.member.token).get(`/api/v1/conversations/${secretId}/messages`).expect(403);
    await authed(users.member.token)
      .post(`/api/v1/conversations/${secretId}/messages`)
      .send({ content: "secret hello" })
      .expect(403);
    await authed(users.member.token)
      .post(`/api/v1/communities/${communityId}/roles`)
      .send({ name: "Mods", allow: ["ManageRoles"], deny: [] })
      .expect(403);

    const ownerMessage = await authed(users.owner.token)
      .post(`/api/v1/conversations/${secretId}/messages`)
      .send({ content: "owners only" })
      .expect(201);
    expect(ownerMessage.body.content).toBe("owners only");

    const memberList = await authed(users.member.token).get(`/api/v1/communities/${communityId}`).expect(200);
    expect(memberList.body.channels.some((channel: { name: string }) => channel.name === "secret")).toBe(false);

    const visible = await authed(users.member.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: `hello @${users.owner.username}` })
      .expect(201);
    expect(visible.body.content).toBe(`hello @${users.owner.username}`);
    expect(visible.body.mentions).toEqual([{ userId: users.owner.id, username: users.owner.username }]);

    const reply = await authed(users.owner.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: "reply body", replyToId: visible.body.id })
      .expect(201);
    expect(reply.body.replyTo.id).toBe(visible.body.id);

    const edited = await authed(users.owner.token)
      .patch(`/api/v1/conversations/${generalId}/messages/${reply.body.id}`)
      .send({ content: "edited **body** <script>alert(1)</script>" })
      .expect(200);
    expect(edited.body.content).toContain("<script>");

    await authed(users.owner.token).delete(`/api/v1/conversations/${generalId}/messages/${reply.body.id}`).expect(200);
    const afterDelete = await authed(users.member.token).get(`/api/v1/conversations/${generalId}/messages`).expect(200);
    const tombstone = afterDelete.body.messages.find((message: { id: string }) => message.id === reply.body.id);
    expect(tombstone.deleted).toBe(true);
    expect(tombstone.content).toBeNull();

    const ids: string[] = [];
    for (let index = 0; index < 25; index += 1) {
      const sent = await authed(users.owner.token)
        .post(`/api/v1/conversations/${generalId}/messages`)
        .send({ content: `page ${index}` })
        .expect(201);
      ids.push(sent.body.id as string);
    }
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 5; page += 1) {
      const query = cursor ? `?limit=10&cursor=${cursor}` : "?limit=10";
      const response = await authed(users.owner.token)
        .get(`/api/v1/conversations/${generalId}/messages${query}`)
        .expect(200);
      const pageIds = response.body.messages.map((message: { id: string }) => message.id as string);
      expect(pageIds.length).toBeGreaterThan(0);
      seen.push(...pageIds);
      cursor = response.body.nextCursor ?? undefined;
      if (!cursor) break;
    }
    const unique = new Set(seen);
    expect(unique.size).toBe(seen.length);
    for (const id of ids) expect(unique.has(id)).toBe(true);
    expect(cursor).toBeUndefined();
  });

  it("walks friend requests through accept, decline, cancel, remove, block, and mutual friends", async () => {
    const pending = await authed(users.owner.token)
      .post("/api/v1/friends/requests")
      .send({ username: users.member.username })
      .expect(201);
    expect(pending.body.status).toBe("pending");
    let incoming = await authed(users.member.token).get("/api/v1/friends").expect(200);
    expect(incoming.body.incoming).toHaveLength(1);
    await authed(users.member.token).post(`/api/v1/friends/requests/${incoming.body.incoming[0].id}/decline`).expect(201);

    const again = await authed(users.owner.token)
      .post("/api/v1/friends/requests")
      .send({ username: users.member.username })
      .expect(201);
    await authed(users.owner.token).delete(`/api/v1/friends/requests/${again.body.requestId}`).expect(200);

    const accepted = await authed(users.owner.token)
      .post("/api/v1/friends/requests")
      .send({ username: users.member.username })
      .expect(201);
    await authed(users.member.token).post(`/api/v1/friends/requests/${accepted.body.requestId}/accept`).expect(201);
    const friends = await authed(users.owner.token).get("/api/v1/friends").expect(200);
    expect(friends.body.friends.some((person: { id: string }) => person.id === users.member.id)).toBe(true);
    await authed(users.owner.token).delete(`/api/v1/friends/${users.member.id}`).expect(200);

    await authed(users.owner.token).post("/api/v1/friends/requests").send({ username: users.member.username }).expect(201);
    incoming = await authed(users.member.token).get("/api/v1/friends").expect(200);
    await authed(users.member.token).post(`/api/v1/friends/requests/${incoming.body.incoming[0].id}/accept`).expect(201);
    await authed(users.owner.token).post("/api/v1/friends/requests").send({ username: users.pal.username }).expect(201);
    const palIncoming = await authed(users.pal.token).get("/api/v1/friends").expect(200);
    await authed(users.pal.token).post(`/api/v1/friends/requests/${palIncoming.body.incoming[0].id}/accept`).expect(201);
    await authed(users.member.token).post("/api/v1/friends/requests").send({ username: users.pal.username }).expect(201);
    const palFromMember = await authed(users.pal.token).get("/api/v1/friends").expect(200);
    const memberRequest = palFromMember.body.incoming.find(
      (item: { user: { id: string } }) => item.user.id === users.member.id,
    );
    await authed(users.pal.token).post(`/api/v1/friends/requests/${memberRequest.id}/accept`).expect(201);

    const mutual = await authed(users.owner.token).get(`/api/v1/friends/mutual/${users.member.username}`).expect(200);
    expect(mutual.body.users.map((person: { id: string }) => person.id)).toContain(users.pal.id);

    await authed(users.owner.token).post("/api/v1/friends/blocks").send({ username: users.outsider.username }).expect(201);
    await authed(users.outsider.token)
      .post("/api/v1/friends/requests")
      .send({ username: users.owner.username })
      .expect(403);
    await authed(users.outsider.token)
      .post("/api/v1/conversations")
      .send({ kind: "dm", username: users.owner.username })
      .expect(403);

    const dm = await authed(users.owner.token)
      .post("/api/v1/conversations")
      .send({ kind: "dm", username: users.member.username })
      .expect(201);
    await authed(users.outsider.token).get(`/api/v1/conversations/${dm.body.id}/messages`).expect(403);
    const dmPeople = await authed(users.member.token)
      .get(`/api/v1/conversations/${dm.body.id}/mention-candidates`)
      .expect(200);
    expect(dmPeople.body.people.map((person: { id: string }) => person.id).sort()).toEqual(
      [users.owner.id, users.member.id].sort(),
    );
    await authed(users.outsider.token).get(`/api/v1/conversations/${dm.body.id}/mention-candidates`).expect(403);
    const group = await authed(users.owner.token)
      .post("/api/v1/conversations")
      .send({ kind: "group", usernames: [users.member.username, users.pal.username], name: "Trio" })
      .expect(201);
    await authed(users.outsider.token)
      .post(`/api/v1/conversations/${group.body.id}/messages`)
      .send({ content: "intruder" })
      .expect(403);
    const groupPeople = await authed(users.owner.token)
      .get(`/api/v1/conversations/${group.body.id}/mention-candidates`)
      .expect(200);
    expect(groupPeople.body.people.map((person: { username: string }) => person.username).sort()).toEqual(
      [users.owner.username, users.member.username, users.pal.username].sort(),
    );
    await authed(users.outsider.token).get(`/api/v1/conversations/${group.body.id}/mention-candidates`).expect(403);
    await authed(users.member.token)
      .post(`/api/v1/conversations/${group.body.id}/messages`)
      .send({ content: "inside" })
      .expect(201);
  });

  it("rejects anonymous sockets, accepts the session, and shows presence", async () => {
    const created = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Live ${nonce}`, visibility: "public" })
      .expect(201);
    const communityId = created.body.community.id as string;
    const conversationId = created.body.channels[0].conversationId as string;
    await authed(users.member.token).post(`/api/v1/communities/${communityId}/join`).expect(201);

    const before = await authed(users.member.token).get(`/api/v1/communities/${communityId}/members`).expect(200);
    const ownerBefore = before.body.members.find((member: { user: { id: string } }) => member.user.id === users.owner.id);
    expect(ownerBefore.user.status).toBe("offline");

    await expect(connectSocket(baseUrl)).rejects.toThrow(/Authentication required/);
    await expect(connectSocket(baseUrl, { token: "not-a-session" })).rejects.toThrow(/Authentication required/);

    const socket = await connectSocket(baseUrl, { token: users.owner.token });
    const received = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timed out waiting for message:create")), 4000);
      socket.on("message:create", (payload: { message: { content: string | null } }) => {
        if (payload.message.content === "live line") {
          clearTimeout(timer);
          resolve(payload.message.content);
        }
      });
    });
    await authed(users.owner.token)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .send({ content: "live line" })
      .expect(201);
    await expect(received).resolves.toBe("live line");

    const during = await authed(users.member.token).get(`/api/v1/communities/${communityId}/members`).expect(200);
    const ownerDuring = during.body.members.find((member: { user: { id: string } }) => member.user.id === users.owner.id);
    expect(ownerDuring.user.status).toBe("online");

    socket.close();
    const cookieSocket = await connectSocket(baseUrl, { cookie: users.member.token });
    const memberDuring = await authed(users.owner.token).get(`/api/v1/communities/${communityId}/members`).expect(200);
    const memberRow = memberDuring.body.members.find((member: { user: { id: string } }) => member.user.id === users.member.id);
    expect(memberRow.user.status).toBe("online");
    cookieSocket.close();
  });

  async function register(label: string) {
    const username = `${label}${nonce}`.slice(0, 32);
    const response = await request(server)
      .post("/api/v1/auth/register")
      .send({
        email: `m2-${label}-${nonce}@example.com`,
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

function connectSocket(baseUrl: string, auth?: { token?: string; cookie?: string }) {
  return new Promise<Socket>((resolve, reject) => {
    const socket = io(baseUrl, {
      autoConnect: false,
      reconnection: false,
      transports: ["websocket"],
      auth: auth?.token ? { token: auth.token } : {},
      extraHeaders: auth?.cookie ? { cookie: `7chat_session=${auth.cookie}` } : undefined,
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
