import type { MessageView } from "@7chat/types";
import { ApiError } from "@7chat/sdk";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MarkdownBody } from "@/components/messages/MarkdownBody";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { appendMessage } from "@/lib/messages";
import { useRealtime } from "@/lib/realtime";
import { useSession } from "@/stores/session";
import { useTyping } from "@/stores/presence";

export function MessagePane({
  conversationId,
  title,
  subtitle,
}: {
  conversationId: string;
  title: string;
  subtitle?: string;
}) {
  const queryClient = useQueryClient();
  const me = useSession((state) => state.user);
  const { socket } = useRealtime();
  const notices = useTyping((state) => state.notices);
  const parentRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const anchorRef = useRef<number | null>(null);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<MessageView | null>(null);
  const [editing, setEditing] = useState<MessageView | null>(null);
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const conversation = useQuery({
    queryKey: ["conversation", conversationId],
    queryFn: () => api.conversation(conversationId),
  });
  const history = useInfiniteQuery({
    queryKey: ["messages", conversationId],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api.messages(conversationId, { cursor: pageParam, limit: 40 }),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

  const messages = history.data ? [...history.data.pages].reverse().flatMap((page) => page.messages) : [];
  const virtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 84,
    overscan: 8,
  });

  useEffect(() => {
    if (!socket) return;
    socket.emit("conversation:join", { conversationId });
    return () => {
      socket.emit("conversation:leave", { conversationId });
    };
  }, [conversationId, socket]);

  const lastMessage = messages[messages.length - 1];
  useEffect(() => {
    if (!lastMessage || lastMessage.author.id === me?.id) return;
    void api.markRead(conversationId, lastMessage.id).then(() => {
      void queryClient.invalidateQueries({ queryKey: ["community"] });
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    });
  }, [conversationId, lastMessage, me?.id, queryClient]);

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useLayoutEffect(() => {
    const el = parentRef.current;
    if (!el) return;
    if (anchorRef.current != null) {
      el.scrollTop += el.scrollHeight - anchorRef.current;
      anchorRef.current = null;
      return;
    }
    if (stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages.length, messages[messages.length - 1]?.id]);

  async function loadOlder() {
    const el = parentRef.current;
    if (el) anchorRef.current = el.scrollHeight;
    stickRef.current = false;
    await history.fetchNextPage();
  }

  async function send() {
    const content = (editing ? draft : draft).trim();
    if (!content || sending) return;
    setSending(true);
    setFormError(null);
    try {
      if (editing) {
        const message = await api.editMessage(conversationId, editing.id, content);
        appendMessage(queryClient, message);
        setEditing(null);
      } else {
        const message = await api.sendMessage(conversationId, {
          content,
          replyToId: replyTo?.id,
        });
        appendMessage(queryClient, message);
        setReplyTo(null);
        stickRef.current = true;
      }
      setDraft("");
    } catch (error) {
      setFormError(
        error instanceof ApiError && error.status === 429
          ? "You're sending messages too quickly."
          : errorText(error, "The message was not saved."),
      );
    } finally {
      setSending(false);
    }
  }

  function onDraft(value: string) {
    setDraft(value);
    socket?.emit("typing:start", { conversationId });
  }

  const typing = notices.filter(
    (notice) => notice.conversationId === conversationId && notice.until > Date.now() && notice.userId !== me?.id,
  );
  const canSend = conversation.data?.canSend !== false;

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold">{title}</h1>
          {subtitle ? <p className="truncate text-xs text-muted">{subtitle}</p> : null}
        </div>
      </header>

      {history.isLoading ? (
        <p className="px-4 py-6 text-sm text-muted">Loading messages…</p>
      ) : history.isError ? (
        <div className="px-4 py-6">
          <p role="alert" className="text-sm text-danger">
            {errorText(history.error, "Messages could not be loaded.")}
          </p>
          <Button className="mt-3" type="button" variant="secondary" size="sm" onClick={() => void history.refetch()}>
            Try again
          </Button>
        </div>
      ) : messages.length === 0 ? (
        <div className="flex flex-1 items-center px-4">
          <p className="text-sm text-muted">No messages yet.</p>
        </div>
      ) : (
        <div
          ref={parentRef}
          className="min-h-0 flex-1 overflow-y-auto px-4"
          onScroll={(event) => {
            const el = event.currentTarget;
            stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
          }}
        >
          {history.hasNextPage ? (
            <div className="py-3">
              <Button type="button" variant="secondary" size="sm" disabled={history.isFetchingNextPage} onClick={() => void loadOlder()}>
                {history.isFetchingNextPage ? "Loading older messages…" : "Load older messages"}
              </Button>
            </div>
          ) : null}
          <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map((item) => {
              const message = messages[item.index];
              if (!message) return null;
              return (
                <div
                  key={message.id}
                  data-index={item.index}
                  ref={virtualizer.measureElement}
                  className="absolute left-0 top-0 w-full py-2"
                  style={{ transform: `translateY(${item.start}px)` }}
                >
                  <MessageRow
                    message={message}
                    mine={message.author.id === me?.id}
                    onReply={() => {
                      setEditing(null);
                      setReplyTo(message);
                    }}
                    onEdit={() => {
                      setReplyTo(null);
                      setEditing(message);
                      setDraft(message.content ?? "");
                    }}
                    onDelete={() => {
                      void api.deleteMessage(conversationId, message.id).catch((error: unknown) => {
                        setFormError(errorText(error, "The message was not deleted."));
                      });
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="border-t px-4 py-3">
        {typing.length > 0 ? (
          <p className="mb-2 text-xs text-muted">{typing.map((notice) => notice.displayName).join(", ")} is typing…</p>
        ) : null}
        {replyTo ? (
          <p className="mb-2 text-xs text-muted">
            Replying to {replyTo.author.displayName}.{" "}
            <button type="button" className="underline" onClick={() => setReplyTo(null)}>
              Cancel
            </button>
          </p>
        ) : null}
        {editing ? (
          <p className="mb-2 text-xs text-muted">
            Editing your message.{" "}
            <button
              type="button"
              className="underline"
              onClick={() => {
                setEditing(null);
                setDraft("");
              }}
            >
              Cancel
            </button>
          </p>
        ) : null}
        {canSend ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <textarea
              value={draft}
              onChange={(event) => onDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
              rows={2}
              maxLength={4000}
              placeholder="Write a message"
              className="w-full resize-none rounded-md border bg-surface px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Message"
            />
            <div className="mt-2 flex items-center justify-between gap-3">
              <p className="text-xs text-muted">Enter sends. Shift+Enter adds a line. Markdown is stored as you type it.</p>
              <Button type="submit" disabled={sending || draft.trim().length === 0}>
                {sending ? "Sending…" : editing ? "Save" : "Send"}
              </Button>
            </div>
            <FormAlert message={formError} />
          </form>
        ) : (
          <p className="text-sm text-muted">You cannot send messages here.</p>
        )}
      </div>
    </section>
  );
}

function MessageRow({
  message,
  mine,
  onReply,
  onEdit,
  onDelete,
}: {
  message: MessageView;
  mine: boolean;
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const when = new Date(message.createdAt).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return (
    <article className="group rounded-md px-2 py-1 hover:bg-surface">
      <div className="flex items-baseline gap-2">
        <span className="text-sm font-semibold" style={{ color: message.author.accentColor }}>
          {message.author.displayName}
        </span>
        <time className="text-[11px] text-muted" dateTime={message.createdAt}>
          {when}
        </time>
        {message.editedAt && !message.deleted ? <span className="text-[11px] text-muted">edited</span> : null}
      </div>
      {message.replyTo ? (
        <p className="mt-1 border-l-2 border-accent/60 pl-2 text-xs text-muted">
          {message.replyTo.authorName}: {message.replyTo.excerpt ?? "Deleted message"}
        </p>
      ) : null}
      {message.deleted || message.content == null ? (
        <p className="mt-1 text-sm italic text-muted">Message deleted.</p>
      ) : (
        <div className="mt-1">
          <MarkdownBody source={message.content} />
        </div>
      )}
      {!message.deleted ? (
        <div className="mt-1 flex gap-3 text-xs text-muted opacity-100 lg:opacity-0 lg:group-hover:opacity-100">
          <button type="button" className="hover:text-foreground" onClick={onReply}>
            Reply
          </button>
          {mine ? (
            <button type="button" className="hover:text-foreground" onClick={onEdit}>
              Edit
            </button>
          ) : null}
          {mine ? (
            <button type="button" className="hover:text-foreground" onClick={onDelete}>
              Delete
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function FormAlert({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-2 text-sm text-danger">
      {message}
    </p>
  );
}
