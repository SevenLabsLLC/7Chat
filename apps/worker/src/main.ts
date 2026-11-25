import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";
import { parseApiEnv } from "@7chat/config";
import { createSmtpTransportFromUrl, deliverMail, MAIL_QUEUE, outboxTransport, type MailTransport } from "@7chat/mail";
import { PrismaClient } from "@prisma/client";
import { Worker } from "bullmq";

loadEnv({ path: resolve(process.cwd(), ".env") });
loadEnv({ path: resolve(process.cwd(), "../../.env") });

const env = parseApiEnv();
const prisma = new PrismaClient();
const transport: MailTransport = env.SMTP_URL
  ? createSmtpTransportFromUrl(env.SMTP_URL, env.MAIL_FROM)
  : outboxTransport;

const worker = new Worker(
  MAIL_QUEUE,
  async (job: { data: { id?: string } }) => {
    const id = job.data.id;
    if (!id) throw new Error("Mail job is missing an id");
    const result = await deliverMail(
      {
        take: (mailId) => prisma.outboundEmail.findUnique({ where: { id: mailId } }),
        markSent: async (mailId, sentAt) => {
          await prisma.outboundEmail.update({ where: { id: mailId }, data: { sentAt } });
        },
      },
      transport,
      id,
    );
    if (result === "missing") throw new Error("Outbound mail row was not found");
  },
  { connection: { url: env.REDIS_URL, maxRetriesPerRequest: null } },
);

const detail = env.SMTP_URL
  ? "Consuming the mail queue and sending through SMTP."
  : "Consuming the mail queue. SMTP_URL is not set, so delivery is the outbox row and no inbox is contacted.";

console.log(JSON.stringify({ service: "worker", state: "ok", detail }));

worker.on("failed", (job, error) => {
  console.error(JSON.stringify({ service: "worker", state: "degraded", jobId: job?.id ?? null, detail: error.message }));
});

async function shutdown(): Promise<void> {
  await worker.close();
  await prisma.$disconnect();
}

process.on("SIGINT", () => {
  void shutdown().then(() => process.exit(0));
});
process.on("SIGTERM", () => {
  void shutdown().then(() => process.exit(0));
});
