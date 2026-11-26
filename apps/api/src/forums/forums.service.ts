import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Permission } from "@7chat/permissions";
import type { ForumPostDetail, ForumPostView } from "@7chat/types";
import type { CreateForumPostInput, CreateForumReplyInput } from "@7chat/validation";
import { AccessService } from "../access/access.service";
import { ModerationService } from "../moderation/moderation.service";
import { PrismaService } from "../prisma/prisma.service";
import { UsersService } from "../users/users.service";

@Injectable()
export class ForumsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly users: UsersService,
    private readonly moderation: ModerationService,
  ) {}

  async list(userId: string, channelId: string): Promise<{ posts: ForumPostView[] }> {
    await this.requireForum(userId, channelId, "read");
    const posts = await this.prisma.forumPost.findMany({
      where: { channelId },
      include: { author: true, _count: { select: { replies: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const profiles = await this.users.profilesFor(
      posts.map((post) => post.author),
      userId,
    );
    return {
      posts: posts.flatMap((post) => {
        const author = profiles.get(post.authorId);
        if (!author) return [];
        return [
          {
            id: post.id,
            channelId: post.channelId,
            title: post.title,
            content: post.content,
            author,
            createdAt: post.createdAt.toISOString(),
            replyCount: post._count.replies,
          },
        ];
      }),
    };
  }

  async get(userId: string, channelId: string, postId: string): Promise<ForumPostDetail> {
    await this.requireForum(userId, channelId, "read");
    const post = await this.prisma.forumPost.findFirst({
      where: { id: postId, channelId },
      include: { author: true, replies: { include: { author: true }, orderBy: { createdAt: "asc" } } },
    });
    if (!post) throw new NotFoundException("Post not found");
    const profiles = await this.users.profilesFor([post.author, ...post.replies.map((reply) => reply.author)], userId);
    const author = profiles.get(post.authorId);
    if (!author) throw new NotFoundException("Post not found");
    return {
      id: post.id,
      channelId: post.channelId,
      title: post.title,
      content: post.content,
      author,
      createdAt: post.createdAt.toISOString(),
      replyCount: post.replies.length,
      replies: post.replies.flatMap((reply) => {
        const replyAuthor = profiles.get(reply.authorId);
        if (!replyAuthor) return [];
        return [{ id: reply.id, content: reply.content, author: replyAuthor, createdAt: reply.createdAt.toISOString() }];
      }),
    };
  }

  async create(userId: string, channelId: string, input: CreateForumPostInput): Promise<ForumPostDetail> {
    const channel = await this.requireForum(userId, channelId, "write");
    await this.moderation.assertForumPost(userId, channel.channel.communityId, channelId, `${input.title}\n${input.content}`);
    const post = await this.prisma.forumPost.create({
      data: { channelId, authorId: userId, title: input.title, content: input.content },
    });
    return this.get(userId, channelId, post.id);
  }

  async reply(userId: string, channelId: string, postId: string, input: CreateForumReplyInput) {
    const channel = await this.requireForum(userId, channelId, "write");
    await this.moderation.assertForumPost(userId, channel.channel.communityId, channelId, input.content);
    const post = await this.prisma.forumPost.findFirst({ where: { id: postId, channelId }, select: { id: true } });
    if (!post) throw new NotFoundException("Post not found");
    await this.prisma.forumReply.create({
      data: { postId, authorId: userId, content: input.content },
    });
    return this.get(userId, channelId, postId);
  }

  private async requireForum(userId: string, channelId: string, mode: "read" | "write") {
    const required = mode === "write" ? Permission.ViewChannel | Permission.SendMessages : Permission.ViewChannel;
    const channel = await this.access.assertChannel(userId, channelId, required);
    if (channel.channel.type !== "forum") throw new BadRequestException("That channel is not a forum");
    return channel;
  }
}
