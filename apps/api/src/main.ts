import "reflect-metadata";
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";
import { parseApiEnv } from "@7chat/config";
import { createApp } from "./app.factory";

loadEnv({ path: resolve(process.cwd(), ".env") });
loadEnv({ path: resolve(process.cwd(), "../../.env") });

async function bootstrap(): Promise<void> {
  const env = parseApiEnv();
  const app = await createApp(env);
  await app.listen(env.API_PORT, env.API_HOST);
}

void bootstrap();
