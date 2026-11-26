import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));
const packages = path.resolve(root, "../../packages");

export default defineConfig({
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
});
