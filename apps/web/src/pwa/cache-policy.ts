export type CacheDecision = "network-only" | "network-first-shell" | "cache-first";

/**
 * What the shell service worker may store.
 * API and socket traffic stay on the network. Hashed files and icons can be reused.
 * Navigations fall back to the cached document, which does not include messages.
 */
export function cacheDecision(pathname: string, method: string): CacheDecision {
  if (method !== "GET" && method !== "HEAD") return "network-only";
  if (pathname === "/api" || pathname.startsWith("/api/") || pathname.startsWith("/socket.io")) {
    return "network-only";
  }
  if (pathname === "/sw.js" || pathname === "/shell-manifest.json") return "network-only";
  if (pathname.startsWith("/assets/")) return "cache-first";
  if (/\.(?:svg|png|webp|ico|woff2|webmanifest)$/i.test(pathname)) return "cache-first";
  return "network-first-shell";
}
