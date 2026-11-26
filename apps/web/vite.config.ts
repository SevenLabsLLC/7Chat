import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { shellManifest, shellServiceWorkerSource } from "./src/pwa/emit-sw";

function shellWorkerPlugin(): Plugin {
  const cacheName = `7chat-shell-${Date.now().toString(36)}`;
  return {
    name: "7chat-shell-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: shellServiceWorkerSource(cacheName),
      });
      this.emitFile({
        type: "asset",
        fileName: "shell-manifest.json",
        source: JSON.stringify(shellManifest(Object.keys(bundle))),
      });
    },
  };
}

const root = path.dirname(fileURLToPath(import.meta.url));
const packages = path.resolve(root, "../../packages");

export default defineConfig({
  plugins: [react(), shellWorkerPlugin()],
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(root, "src") },
      { find: "@7chat/sdk", replacement: path.join(packages, "sdk/src/index.ts") },
      { find: "@7chat/permissions", replacement: path.join(packages, "permissions/src/index.ts") },
      { find: "@7chat/validation", replacement: path.join(packages, "validation/src/index.ts") },
      { find: "@7chat/types", replacement: path.join(packages, "types/src/index.ts") },
      { find: "@7chat/ui/tokens.css", replacement: path.join(packages, "ui/src/tokens.css") },
      { find: "@7chat/ui", replacement: path.join(packages, "ui/src/index.ts") },
    ],
  },
  test: {
    environment: "node",
    include: ["src/**/*.spec.ts"],
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": {
        target: process.env.API_PROXY_TARGET ?? "http://127.0.0.1:3001",
        changeOrigin: true,
      },
      "/socket.io": {
        target: process.env.API_PROXY_TARGET ?? "http://127.0.0.1:3001",
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
