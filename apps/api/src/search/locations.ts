import type { PrismaService } from "../prisma/prisma.service";

export interface ConversationLocation {
  kind: "channel" | "dm" | "group" | "thread";
  communityId: string | null;
  channelId: string | null;
  conversationId: string;
}

export async function locateConversations(
  prisma: PrismaService,
  conversationIds: string[],
): Promise<Map<string, ConversationLocation>> {
  const unique = [...new Set(conversationIds)];
  const map = new Map<string, ConversationLocation>();
  if (unique.length === 0) return map;
  const conversations = await prisma.conversation.findMany({
    where: { id: { in: unique } },
    include: {
      channel: { select: { id: true, communityId: true } },
      parentMessage: {
        select: {
          conversation: {
            select: {
              id: true,
              kind: true,
              channel: { select: { id: true, communityId: true } },
            },
          },
        },
      },
    },
  });
  for (const conversation of conversations) {
    if (conversation.kind === "thread") {
      const parent = conversation.parentMessage?.conversation;
      map.set(conversation.id, {
        kind: "thread",
        communityId: parent?.channel?.communityId ?? null,
        channelId: parent?.channel?.id ?? null,
        conversationId: conversation.id,
      });
      continue;
    }
    map.set(conversation.id, {
      kind: conversation.kind,
      communityId: conversation.channel?.communityId ?? null,
      channelId: conversation.channel?.id ?? null,
      conversationId: conversation.id,
    });
  }
  return map;
}
