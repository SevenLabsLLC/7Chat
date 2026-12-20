import type { ForumPostView } from "@7chat/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ForumComposer } from "@/components/forums/ForumComposer";
import { MarkdownBody } from "@/components/messages/MarkdownBody";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { readForumDraft, writeForumDraft } from "@/lib/forum-drafts";
import { useRealtime } from "@/lib/realtime";
import { useTyping } from "@/stores/presence";
import { useSession } from "@/stores/session";

export function ForumPane({
  channelId,
  conversationId,
  title,
  subtitle,
}: {
  channelId: string;
  conversationId: string;
  title: string;
  subtitle?: string;
}) {
  const [postId, setPostId] = useState<string | null>(null);
  const { socket } = useRealtime();
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!socket) return;
    socket.emit("conversation:join", { conversationId });
    return () => {
      socket.emit("conversation:leave", { conversationId });
    };
  }, [conversationId, socket]);

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (postId) {
    return <ForumPost channelId={channelId} conversationId={conversationId} postId={postId} onBack={() => setPostId(null)} />;
  }
  return <ForumList channelId={channelId} conversationId={conversationId} title={title} subtitle={subtitle} onOpen={setPostId} />;
}

function ForumList({
  channelId,
  conversationId,
  title,
  subtitle,
  onOpen,
}: {
  channelId: string;
  conversationId: string;
  title: string;
  subtitle?: string;
  onOpen: (postId: string) => void;
}) {
  const queryClient = useQueryClient();
  const me = useSession((state) => state.user);
  const notices = useTyping((state) => state.notices);
  const posts = useQuery({ queryKey: ["forum", channelId], queryFn: () => api.forumPosts(channelId) });
  const draftKey = `forum:${channelId}`;
  const initial = readForumDraft(draftKey);
  const [titleDraft, setTitleDraft] = useState(initial.title);
  const [body, setBody] = useState(initial.body);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const typing = notices.filter(
    (notice) => notice.conversationId === conversationId && notice.until > Date.now() && notice.userId !== me?.id,
  );

  useEffect(() => {
    writeForumDraft(draftKey, { title: titleDraft, body });
  }, [body, draftKey, titleDraft]);

  async function create() {
    if (lock.current || titleDraft.trim().length === 0 || body.trim().length === 0) return;
    lock.current = true;
    setPending(true);
    setError(null);
    try {
      const post = await api.createForumPost(channelId, { title: titleDraft, content: body });
      setTitleDraft("");
      setBody("");
      writeForumDraft(draftKey, { title: "", body: "" });
      await queryClient.invalidateQueries({ queryKey: ["forum", channelId] });
      onOpen(post.id);
    } catch (caught) {
      setError(errorText(caught, "The post was not created."));
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <header className="border-b px-4 py-3">
        <h1 className="text-base font-semibold">Forum · {title}</h1>
        {subtitle ? <p className="text-xs text-muted">{subtitle}</p> : null}
        <p className="mt-1 text-xs text-muted">Posts and replies stay in this forum. They are not channel messages.</p>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {posts.isLoading ? <p className="text-sm text-muted">Loading posts…</p> : null}
        {posts.isError ? (
          <div>
            <p className="text-sm text-danger">{errorText(posts.error, "Posts could not be loaded.")}</p>
            <Button className="mt-3" type="button" variant="secondary" size="sm" onClick={() => void posts.refetch()}>
              Try again
            </Button>
          </div>
        ) : null}
        {posts.data && posts.data.posts.length === 0 ? <p className="text-sm text-muted">No posts yet.</p> : null}
        <ul className="space-y-2">
          {posts.data?.posts.map((post) => (
            <li key={post.id}>
              <button type="button" onClick={() => onOpen(post.id)} className="w-full rounded-md border px-3 py-2 text-left hover:bg-surface">
                <PostSummary post={post} />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="composer-dock border-t px-4 pt-3">
        {typing.length > 0 ? (
          <p className="mb-2 text-xs text-muted">{typing.map((notice) => notice.displayName).join(", ")} is typing…</p>
        ) : null}
        <Input
          value={titleDraft}
          onChange={(event) => setTitleDraft(event.target.value)}
          placeholder="Post title"
          aria-label="Post title"
          maxLength={120}
          required
        />
        <div className="mt-2">
          <ForumComposer
            conversationId={conversationId}
            value={body}
            onChange={setBody}
            onSubmit={() => void create()}
            pending={pending}
            disabled={titleDraft.trim().length === 0}
            submitLabel="Post"
            pendingLabel="Posting…"
            placeholder="Write the post"
            ariaLabel="Post body"
            required
          />
        </div>
        {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
      </div>
    </section>
  );
}

function ForumPost({
  channelId,
  conversationId,
  postId,
  onBack,
}: {
  channelId: string;
  conversationId: string;
  postId: string;
  onBack: () => void;
}) {
  const queryClient = useQueryClient();
  const me = useSession((state) => state.user);
  const notices = useTyping((state) => state.notices);
  const post = useQuery({ queryKey: ["forum-post", channelId, postId], queryFn: () => api.forumPost(channelId, postId) });
  const draftKey = `forum-reply:${postId}`;
  const [reply, setReply] = useState(() => readForumDraft(draftKey).body);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const typing = notices.filter(
    (notice) => notice.conversationId === conversationId && notice.until > Date.now() && notice.userId !== me?.id,
  );

  useEffect(() => {
    writeForumDraft(draftKey, { title: "", body: reply });
  }, [draftKey, reply]);

  async function submit() {
    if (lock.current || reply.trim().length === 0) return;
    lock.current = true;
    setPending(true);
    setError(null);
    try {
      await api.replyForumPost(channelId, postId, { content: reply });
      setReply("");
      writeForumDraft(draftKey, { title: "", body: "" });
      await queryClient.invalidateQueries({ queryKey: ["forum-post", channelId, postId] });
      await queryClient.invalidateQueries({ queryKey: ["forum", channelId] });
    } catch (caught) {
      setError(errorText(caught, "The reply was not saved."));
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <header className="border-b px-4 py-3">
        <button type="button" className="text-sm text-accent" onClick={onBack}>
          Back to posts
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {post.isLoading ? <p className="text-sm text-muted">Loading post…</p> : null}
        {post.isError ? (
          <div>
            <p className="text-sm text-danger">{errorText(post.error, "This post could not be loaded.")}</p>
            <Button className="mt-3" type="button" variant="secondary" size="sm" onClick={() => void post.refetch()}>
              Try again
            </Button>
          </div>
        ) : null}
        {post.data ? (
          <article>
            <h1 className="text-lg font-semibold">{post.data.title}</h1>
            <p className="mt-1 text-xs text-muted">{post.data.author.displayName}</p>
            <div className="mt-3">
              <MarkdownBody source={post.data.content} />
            </div>
            <h2 className="mt-6 text-xs font-medium uppercase tracking-[0.16em] text-muted">Replies</h2>
            {post.data.replies.length === 0 ? <p className="mt-2 text-sm text-muted">No replies yet.</p> : null}
            <ul className="mt-2 space-y-3">
              {post.data.replies.map((item) => (
                <li key={item.id} className="rounded-md border px-3 py-2">
                  <p className="text-sm font-medium" style={{ color: item.author.accentColor }}>
                    {item.author.displayName}
                  </p>
                  <div className="mt-1">
                    <MarkdownBody source={item.content} />
                  </div>
                </li>
              ))}
            </ul>
          </article>
        ) : null}
      </div>
      <div className="composer-dock border-t px-4 pt-3">
        {typing.length > 0 ? (
          <p className="mb-2 text-xs text-muted">{typing.map((notice) => notice.displayName).join(", ")} is typing…</p>
        ) : null}
        <ForumComposer
          conversationId={conversationId}
          value={reply}
          onChange={setReply}
          onSubmit={() => void submit()}
          pending={pending}
          submitLabel="Reply"
          pendingLabel="Replying…"
          placeholder="Write a reply"
          ariaLabel="Forum reply"
        />
        {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
      </div>
    </section>
  );
}

function PostSummary({ post }: { post: ForumPostView }) {
  return (
    <span className="block">
      <span className="block text-sm font-medium">{post.title}</span>
      <span className="mt-1 block text-xs text-muted">
        {post.author.displayName} · {post.replyCount} {post.replyCount === 1 ? "reply" : "replies"}
      </span>
    </span>
  );
}
