import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    swc.vite({
      jsc: {
        target: "es2022",
        parser: { syntax: "typescript", decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    }),
  ],
  test: {
    environment: "node",
    fileParallelism: false,
    hookTimeout: 30_000,
    testTimeout: 30_000,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://7chat:7chat@127.0.0.1:5432/7chat",
      REDIS_URL: process.env.REDIS_URL ?? "redis://127.0.0.1:6379",
      COOKIE_SECURE: "false",
      ENABLE_SWAGGER: "false",
      AUTH_RATE_LIMIT_MAX: "1000",
      MESSAGE_RATE_LIMIT_MAX: "500",
      CORS_ORIGINS: "http://localhost:5173,http://127.0.0.1:5173",
    },
  },
});
