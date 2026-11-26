import "reflect-metadata";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readdir } from "node:fs/promises";
import { mkdtempSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { parseApiEnv } from "@7chat/config";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.factory";
import { PrismaService } from "../src/prisma/prisma.service";

const nonce = randomBytes(4).toString("hex");
const password = "correcthorse1";
const uploadDir = mkdtempSync(join(tmpdir(), "7chat-profile-media-"));

describe("profile and community images", () => {
  let app: INestApplication;
  let server: Server;
  const users: Record<"owner" | "member" | "outsider", { token: string; id: string; username: string }> = {} as never;

  beforeAll(async () => {
    execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], { stdio: "inherit", env: process.env });
    app = await createApp(parseApiEnv({ ...process.env, UPLOAD_DIR: uploadDir }));
    await app.listen(0, "127.0.0.1");
    server = app.getHttpServer() as Server;
    users.owner = await register("owner");
    users.member = await register("member");
    users.outsider = await register("outsider");
  });

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    await prisma.user.deleteMany({ where: { email: { startsWith: "media-" } } });
    await app.close();
  });

  it("keeps an https avatar, then stores a webp that a session must load", async () => {
    const kept = await authed(users.owner.token)
      .patch("/api/v1/users/me")
      .send({ avatarUrl: "https://example.com/already.png", bio: "kept" })
      .expect(200);
    expect(kept.body.avatarUrl).toBe("https://example.com/already.png");

    const bio = await authed(users.owner.token).patch("/api/v1/users/me").send({ bio: "still kept" }).expect(200);
    expect(bio.body.avatarUrl).toBe("https://example.com/already.png");
    expect(bio.body.bio).toBe("still kept");

    const png = await raster(80, 80);
    const uploaded = await request(server)
      .post("/api/v1/users/me/avatar")
      .set("Authorization", `Bearer ${users.owner.token}`)
      .attach("file", png, { filename: "face.png", contentType: "image/png" })
      .expect(201);
    expect(uploaded.body.avatarUrl).toBe(`/api/v1/media/users/${users.owner.id}/avatar`);
    expect(uploaded.body.bio).toBe("still kept");

    await request(server).get(uploaded.body.avatarUrl).expect(401);
    const bytes = await authed(users.member.token).get(`${uploaded.body.avatarUrl}?size=512`).expect(200);
    expect(bytes.headers["content-type"]).toContain("image/webp");
    expect(bytes.headers["cache-control"]).toContain("private");
    expect(bytes.headers["x-content-type-options"]).toBe("nosniff");
    const meta = await sharp(bytes.body).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBeLessThanOrEqual(80);
    expect(meta.height).toBeLessThanOrEqual(80);

    const listed = await names(users.owner.id, "avatar");
    expect(listed).toContain("64.webp");
    expect(listed).not.toContain("512.webp");

    const replaced = await request(server)
      .post("/api/v1/users/me/avatar")
      .set("Authorization", `Bearer ${users.owner.token}`)
      .attach("file", await raster(20, 20), { filename: "small.png", contentType: "image/png" })
      .expect(201);
    const small = await sharp((await authed(users.owner.token).get(replaced.body.avatarUrl).expect(200)).body).metadata();
    expect(small.width).toBeLessThanOrEqual(20);
    expect(await names(users.owner.id, "avatar")).not.toContain("64.webp");

    const cleared = await authed(users.owner.token).delete("/api/v1/users/me/avatar").expect(200);
    expect(cleared.body.avatarUrl).toBeNull();
    await authed(users.owner.token).get(`/api/v1/media/users/${users.owner.id}/avatar`).expect(404);
    expect(await names(users.owner.id, "avatar")).not.toContain("native.webp");
  });

  it("rejects svg and html and strips a gps marker from a banner", async () => {
    await request(server)
      .post("/api/v1/users/me/banner")
      .set("Authorization", `Bearer ${users.owner.token}`)
      .attach("file", Buffer.from("<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>"), {
        filename: "mark.svg",
        contentType: "image/svg+xml",
      })
      .expect(400);
    await request(server)
      .post("/api/v1/users/me/banner")
      .set("Authorization", `Bearer ${users.owner.token}`)
      .attach("file", Buffer.from("<!DOCTYPE html><html></html>"), {
        filename: "page.html",
        contentType: "text/html",
      })
      .expect(400);

    const uploaded = await request(server)
      .post("/api/v1/users/me/banner")
      .set("Authorization", `Bearer ${users.owner.token}`)
      .attach("file", await jpegWithGps(), { filename: "where.jpg", contentType: "image/jpeg" })
      .expect(201);
    const body = (await authed(users.owner.token).get(uploaded.body.bannerUrl).expect(200)).body as Buffer;
    expect(body.includes(Buffer.from("GPSLatitude"))).toBe(false);
    expect(body.subarray(0, 4).toString("ascii")).toBe("RIFF");
    await authed(users.owner.token).delete("/api/v1/users/me/banner").expect(200);
  });

  it("gates community icon and banner on ManageCommunity and still serves an older https icon", async () => {
    const created = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Icons ${nonce}`, visibility: "public", iconUrl: "https://example.com/icon.png" })
      .expect(201);
    const communityId = created.body.community.id as string;
    expect(created.body.community.iconUrl).toBe("https://example.com/icon.png");
    const generalId = created.body.channels[0].conversationId as string;

    const invite = await authed(users.owner.token).post(`/api/v1/communities/${communityId}/invites`).send({}).expect(201);
    await authed(users.member.token).post(`/api/v1/invites/${invite.body.code}/join`).expect(201);

    await request(server)
      .post(`/api/v1/communities/${communityId}/icon`)
      .set("Authorization", `Bearer ${users.member.token}`)
      .attach("file", await raster(48, 48), { filename: "icon.png", contentType: "image/png" })
      .expect(403);

    const icon = await request(server)
      .post(`/api/v1/communities/${communityId}/icon`)
      .set("Authorization", `Bearer ${users.owner.token}`)
      .attach("file", await raster(48, 48), { filename: "icon.png", contentType: "image/png" })
      .expect(201);
    expect(icon.body.community.iconUrl).toBe(`/api/v1/media/communities/${communityId}/icon`);
    const iconBytes = await authed(users.outsider.token).get(icon.body.community.iconUrl).expect(200);
    const iconMeta = await sharp(iconBytes.body).metadata();
    expect(iconMeta.format).toBe("webp");
    expect(iconMeta.width).toBeLessThanOrEqual(48);

    const banner = await request(server)
      .post(`/api/v1/communities/${communityId}/banner`)
      .set("Authorization", `Bearer ${users.owner.token}`)
      .attach("file", await raster(120, 40), { filename: "banner.png", contentType: "image/png" })
      .expect(201);
    expect(banner.body.community.bannerUrl).toBe(`/api/v1/media/communities/${communityId}/banner`);

    const message = await authed(users.owner.token)
      .post(`/api/v1/conversations/${generalId}/messages`)
      .send({ content: `keep this ${nonce}` })
      .expect(201);
    const note = await request(server)
      .post(`/api/v1/conversations/${generalId}/attachments`)
      .set("Authorization", `Bearer ${users.owner.token}`)
      .attach("file", Buffer.from("hello attachment"), { filename: "note.txt", contentType: "text/plain" })
      .expect(201);
    expect(note.body.contentType).toBe("text/plain");
    expect(note.body.scanStatus).toBe("not_scanned");

    const history = await authed(users.owner.token).get(`/api/v1/conversations/${generalId}/messages`).expect(200);
    expect(history.body.messages.some((item: { id: string; content: string }) => item.id === message.body.id && item.content === `keep this ${nonce}`)).toBe(true);

    const removed = await authed(users.owner.token).delete(`/api/v1/communities/${communityId}/icon`).expect(200);
    expect(removed.body.community.iconUrl).toBeNull();
    expect(removed.body.community.bannerUrl).toBe(`/api/v1/media/communities/${communityId}/banner`);
    await authed(users.outsider.token).get(`/api/v1/media/communities/${communityId}/icon`).expect(404);

    const priv = await authed(users.owner.token)
      .post("/api/v1/communities")
      .send({ name: `Closed ${nonce}`, visibility: "private" })
      .expect(201);
    const privateId = priv.body.community.id as string;
    const privateIcon = await request(server)
      .post(`/api/v1/communities/${privateId}/icon`)
      .set("Authorization", `Bearer ${users.owner.token}`)
      .attach("file", await raster(32, 32), { filename: "lock.png", contentType: "image/png" })
      .expect(201);
    await authed(users.outsider.token).get(privateIcon.body.community.iconUrl).expect(403);
    await authed(users.owner.token).get(privateIcon.body.community.iconUrl).expect(200);

    await authed(users.owner.token)
      .patch(`/api/v1/communities/${privateId}`)
      .send({ iconUrl: "https://example.com/back.png" })
      .expect(200);
    await authed(users.owner.token).get(`/api/v1/media/communities/${privateId}/icon`).expect(404);
    const detail = await authed(users.owner.token).get(`/api/v1/communities/${privateId}`).expect(200);
    expect(detail.body.community.iconUrl).toBe("https://example.com/back.png");
  });

  async function register(label: string) {
    const username = `img${label}${nonce}`.slice(0, 32);
    const response = await request(server)
      .post("/api/v1/auth/register")
      .send({
        email: `media-${label}-${nonce}@example.com`,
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
      get: (url: string) => call.get(url).set("Authorization", header).buffer(true),
      post: (url: string) => call.post(url).set("Authorization", header),
      patch: (url: string) => call.patch(url).set("Authorization", header),
      delete: (url: string) => call.delete(url).set("Authorization", header),
    };
  }
});

async function names(userId: string, kind: string): Promise<string[]> {
  try {
    return await readdir(join(uploadDir, "media", "users", userId, kind));
  } catch {
    return [];
  }
}

async function raster(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 200, g: 40, b: 40 } },
  })
    .png()
    .toBuffer();
}

async function jpegWithGps(): Promise<Buffer> {
  const jpeg = await sharp({
    create: { width: 40, height: 24, channels: 3, background: { r: 8, g: 16, b: 32 } },
  })
    .jpeg()
    .toBuffer();
  const payload = Buffer.from("Exif\0\0GPSLatitude\0GPSLongitude", "ascii");
  const segment = Buffer.alloc(4 + payload.length);
  segment[0] = 0xff;
  segment[1] = 0xe1;
  segment.writeUInt16BE(payload.length + 2, 2);
  payload.copy(segment, 4);
  return Buffer.concat([jpeg.subarray(0, 2), segment, jpeg.subarray(2)]);
}
