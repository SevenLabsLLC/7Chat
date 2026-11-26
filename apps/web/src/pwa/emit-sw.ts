import { cacheDecision } from "./cache-policy";

const STATIC_SHELL = ["/", "/index.html", "/manifest.webmanifest", "/favicon.svg", "/icon-192.png", "/icon-512.png", "/theme-boot.js"];

export function shellServiceWorkerSource(cacheName: string): string {
  return `const CACHE = ${JSON.stringify(cacheName)};
const cacheDecision = ${cacheDecision.toString()};

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const response = await fetch("/shell-manifest.json", { cache: "no-store" });
    if (!response.ok) throw new Error("7Chat shell manifest was not found");
    const files = await response.json();
    if (!Array.isArray(files) || files.some((file) => typeof file !== "string" || !file.startsWith("/"))) {
      throw new Error("7Chat shell manifest is not a list of paths");
    }
    const cache = await caches.open(CACHE);
    await cache.addAll(files);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const decision = cacheDecision(url.pathname, request.method);
  if (decision === "network-only") return;
  if (decision === "cache-first") {
    event.respondWith(fromCache(request, true));
    return;
  }
  event.respondWith(fromNetwork(request));
});

async function matchCached(cache, request) {
  const url = new URL(request.url);
  return (await cache.match(request)) || (await cache.match(request.url)) || (await cache.match(url.pathname));
}

async function fromCache(request, storeFresh) {
  const cache = await caches.open(CACHE);
  const cached = await matchCached(cache, request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (storeFresh && response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const again = await matchCached(cache, request);
    if (again) return again;
    throw error;
  }
}

async function fromNetwork(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    const cached = (await matchCached(cache, request)) || (await cache.match("/index.html")) || (await cache.match("/"));
    if (cached) return cached;
    return new Response("7Chat is offline and this page is not in the shell cache.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
`;
}

export function shellManifest(bundleNames: string[]): string[] {
  const files = new Set<string>(STATIC_SHELL);
  for (const name of bundleNames) {
    if (name.endsWith(".map") || name === "sw.js" || name === "shell-manifest.json") continue;
    files.add(name.startsWith("/") ? name : `/${name}`);
  }
  return [...files];
}
