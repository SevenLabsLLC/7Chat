import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { apiContentSecurityPolicy } from "./security-headers";

describe("API content security policy", () => {
  it("uses a closed policy when Swagger is off", () => {
    const policy = apiContentSecurityPolicy(false);
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain("unsafe-inline");
    expect(policy).not.toContain("unsafe-eval");
  });

  it("allows Swagger's inline assets only when Swagger is on", () => {
    const policy = apiContentSecurityPolicy(true);
    expect(policy).toContain("script-src 'self' 'unsafe-inline'");
    expect(policy).toContain("style-src 'self' 'unsafe-inline'");
    expect(policy).not.toContain("unsafe-eval");
  });
});

describe("web nginx policy", () => {
  const headers = readFileSync(
    resolve(__dirname, "../../../../infrastructure/docker/security-headers.inc"),
    "utf8",
  );

  it("allows same-origin and blob scripts, and inline style attributes", () => {
    expect(headers).toContain("script-src 'self'");
    expect(headers).toContain("style-src-attr 'unsafe-inline'");
    expect(headers).not.toContain("unsafe-eval");
    expect(headers).not.toMatch(/script-src[^;]*unsafe-inline/);
  });
});
