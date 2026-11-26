import "reflect-metadata";
import { execFileSync } from "node:child_process";
import type { INestApplication } from "@nestjs/common";
import { parseApiEnv } from "@7chat/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.factory";

describe("milestone 7 hardening", () => {
  let app: INestApplication;

  beforeAll(async () => {
    execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      stdio: "inherit",
      env: process.env,
    });
    app = await createApp(parseApiEnv());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("sends a closed content security policy and does not cache health", async () => {
    const health = await request(app.getHttpServer()).get("/api/v1/health").expect(200);
    expect(health.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(health.headers["x-frame-options"]).toBe("DENY");
    expect(health.headers["cache-control"]).toContain("no-store");
    expect(health.body.checks.database).toBe("up");
  });

  it("exposes process metrics without connection strings", async () => {
    await request(app.getHttpServer()).get("/api/v1/health").expect(200);
    const metrics = await request(app.getHttpServer()).get("/api/v1/metrics").expect(200);
    expect(metrics.headers["content-type"]).toMatch(/text\/plain/);
    expect(metrics.text).toContain('7chat_dependency_up{dependency="database"} 1');
    expect(metrics.text).toMatch(/7chat_http_requests_total\{method="GET",status_class="2xx"\} [1-9]/);
    expect(metrics.text).not.toContain("postgresql://");
    expect(metrics.text).not.toContain("redis://");
    expect(metrics.text).not.toContain("/api/v1/");
    await request(app.getHttpServer()).get("/api/docs").expect(404);
  });
});
