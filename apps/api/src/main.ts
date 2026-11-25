import "reflect-metadata";
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";
import { parseApiEnv, parseStaffEmails } from "@7chat/config";
import { createApp } from "./app.factory";
import { PrismaService } from "./prisma/prisma.service";

loadEnv({ path: resolve(process.cwd(), ".env") });
loadEnv({ path: resolve(process.cwd(), "../../.env") });

async function bootstrap(): Promise<void> {
  const env = parseApiEnv();
  const app = await createApp(env);
  const staffEmails = parseStaffEmails(env.STAFF_EMAILS);
  if (staffEmails.length > 0) {
    await app.get(PrismaService).user.updateMany({
      where: { email: { in: staffEmails } },
      data: { staff: true },
    });
  }
  await app.listen(env.API_PORT, env.API_HOST);
}

void bootstrap();
