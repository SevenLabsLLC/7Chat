import { Injectable, NotFoundException } from "@nestjs/common";
import type { BookmarkListItem } from "@7chat/types";
import { AccessService } from "../access/access.service";
import { messageInclude, MessagePresenter, type MessageRow } from "../messages/message-presenter";
import { PrismaService } from "../prisma/prisma.service";
import { locateConversations } from "../search/locations";

@Injectable()
export class BookmarksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly presenter: MessagePresenter,
  ) {}

  async save(userId: string, messageId: string) {
    const message = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!message || message.deletedAt) throw new NotFoundException("Message not found");
    await this.access.assertConversation(userId, message.conversationId, "read");
    await this.prisma.bookmark.upsert({
      where: { userId_messageId: { userId, messageId } },
      create: { userId, messageId },
      update: {},
    });
    return { ok: true as const };
  }

  async remove(userId: string, messageId: string) {
    await this.prisma.bookmark.deleteMany({ where: { userId, messageId } });
    return { ok: true as const };
  }

  async list(userId: string): Promise<{ bookmarks: BookmarkListItem[] }> {
    const rows = await this.prisma.bookmark.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { message: { include: messageInclude } },
    });
    const readable: Array<{ savedAt: Date; message: MessageRow }> = [];
    for (const row of rows) {
      if (row.message.deletedAt) continue;
      if (!(await this.access.canReadConversation(userId, row.message.conversationId))) continue;
      readable.push({ savedAt: row.createdAt, message: row.message });
    }
    const views = await this.presenter.present(
      userId,
      readable.map((row) => row.message),
    );
    const locations = await locateConversations(
      this.prisma,
      views.map((view) => view.conversationId),
    );
    return {
      bookmarks: views.flatMap((message, index) => {
        const place = locations.get(message.conversationId);
        const saved = readable[index];
        if (!place || !saved) return [];
        return [{ message, ...place, savedAt: saved.savedAt.toISOString() }];
      }),
    };
  }
}
