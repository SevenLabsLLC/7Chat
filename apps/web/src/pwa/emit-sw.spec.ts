import { describe, expect, it } from "vitest";
import { cacheDecision } from "./cache-policy";
import { shellManifest, shellServiceWorkerSource } from "./emit-sw";

describe("shell service worker source", () => {
  it("embeds the cache policy and a build cache name", () => {
    const source = shellServiceWorkerSource("7chat-shell-test");
    expect(source).toContain('const CACHE = "7chat-shell-test"');
    expect(source).toContain(cacheDecision.toString());
    expect(source).toContain("cache.match(request.url)");
    expect(source).not.toContain("/api/v1/auth");
    expect(source).not.toContain("showNotification");
    expect(source).not.toContain('addEventListener("push"');
    expect(source).not.toContain("notification");
  });

  it("lists the shell and build files without the worker script", () => {
    expect(shellManifest(["index.html", "assets/app-abc.js", "sw.js", "assets/app-abc.js.map"])).toEqual([
      "/",
      "/index.html",
      "/manifest.webmanifest",
      "/favicon.svg",
      "/icon-192.png",
      "/icon-512.png",
      "/theme-boot.js",
      "/assets/app-abc.js",
    ]);
  });
});
