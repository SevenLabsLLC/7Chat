import { Inject, Injectable, OnModuleDestroy } from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import { MAIL_QUEUE } from "@7chat/mail";
import { Queue } from "bullmq";
import { API_ENV } from "../env";
import { PrismaService } from "../prisma/prisma.service";

export interface OutboundDraft {
  toAddress: string;
  subject: string;
  textBody: string;
  kind: "verification" | "password_reset";
}

@Injectable()
export class MailService implements OnModuleDestroy {
  private readonly queue: Queue;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(API_ENV) env: ApiEnv,
  ) {
    this.queue = new Queue(MAIL_QUEUE, {
      connection: { url: env.REDIS_URL, maxRetriesPerRequest: null },
    });
  }

  async enqueue(draft: OutboundDraft): Promise<string> {
    const row = await this.prisma.outboundEmail.create({ data: draft });
    await this.queue.add(
      "deliver",
      { id: row.id },
      { attempts: 5, backoff: { type: "exponential", delay: 1000 }, removeOnComplete: 200 },
    );
    return row.id;
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }
}
