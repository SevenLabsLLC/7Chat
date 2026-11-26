import type { AttachmentView, MessageView, SlashCommandView } from "@7chat/types";
import { ApiError } from "@7chat/sdk";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent as ReactDragEvent, type ReactNode } from "react";
import { MarkdownBody } from "@/components/messages/MarkdownBody";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { readDraft, writeDraft, type DraftReply } from "@/lib/drafts";
import { errorText } from "@/lib/errors";
import { attachmentUploadName } from "@/lib/files";
import { appendMessage, applyPoll, patchReactions, setBookmarked } from "@/lib/messages";
import { usePending, type PendingMessage } from "@/lib/pending";
import { useRealtime } from "@/lib/realtime";
import { useMatchMedia } from "@/lib/use-media";
import { useSession } from "@/stores/session";
import { CallJoin } from "@/components/voice/VoiceStage";
import { useTyping } from "@/stores/presence";

const REACTIONS = ["👍", "❤️", "🎉", "✅"] as const;

export function MessagePane({
  conversationId,
  title,
  subtitle,
  onBack,
  initialThreadId,
  call,
  commandsCommunityId,
}: {
  conversationId: string;
  title: string;
  subtitle?: string;
  onBack?: () => void;
  initialThreadId?: string | null;
  call?: { kind: "dm" | "group"; title: string };
  commandsCommunityId?: string;
}) {
  const [threadId, setThreadId] = useState<string | null>(initialThreadId ?? null);
  if (threadId && !onBack) {
    return (
      <MessagePane
        conversationId={threadId}
        title="Thread"
        subtitle={`In ${title}`}
        onBack={() => setThreadId(null)}
      />
    );
  }
  return (
    <ConversationView
      conversationId={conversationId}
      title={title}
      subtitle={subtitle}
        onBack={onBack}
        onOpenThread={onBack ? undefined : setThreadId}
        call={onBack ? undefined : call}
        commandsCommunityId={onBack ? undefined : commandsCommunityId}
      />
  );
}

function ConversationView({
  conversationId,
  title,
  subtitle,
  onBack,
  onOpenThread,
  call,
  commandsCommunityId,
}: {
  conversationId: string;
  title: string;
  subtitle?: string;
  onBack?: () => void;
  onOpenThread?: (threadId: string) => void;
  call?: { kind: "dm" | "group"; title: string };
  commandsCommunityId?: string;
}) {
  const queryClient = useQueryClient();
  const me = useSession((state) => state.user);
  const { socket } = useRealtime();
  const notices = useTyping((state) => state.notices);
  const parentRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stickRef = useRef(true);
  const anchorRef = useRef<number | null>(null);
  const initialDraft = readDraft(conversationId);
  const [draft, setDraft] = useState(initialDraft.text);
  const [replyTo, setReplyTo] = useState<DraftReply | null>(initialDraft.reply);
  const [editing, setEditing] = useState<MessageView | null>(null);
  const [editText, setEditText] = useState("");
  const [threadDraft, setThreadDraft] = useState<MessageView | null>(null);
  const [threadText, setThreadText] = useState("");
  const [pendingFiles, setPendingFiles] = useState<AttachmentView[]>(initialDraft.files);
  const [pollMode, setPollMode] = useState(false);
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [commandNotice, setCommandNotice] = useState<string | null>(null);
  const sendLock = useRef(false);
  const hydrated = useRef(false);
  const draftRef = useRef(draft);
  const filesRef = useRef(pendingFiles);
  const replyRef = useRef(replyTo);
  draftRef.current = draft;
  filesRef.current = pendingFiles;
  replyRef.current = replyTo;
  const enterSends = useMatchMedia("(min-width: 768px) and (pointer: fine)");
  const narrow = useMatchMedia("(max-width: 767px)");
  const pendingItems = usePending((state) => state.items);
  const pending = pendingItems.filter((item) => item.conversationId === conversationId);
  const commandQuery = useQuery({
    queryKey: ["commands", commandsCommunityId],
    queryFn: () => api.communityCommands(commandsCommunityId ?? ""),
    enabled: Boolean(commandsCommunityId),
  });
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
    estimateSize: () => 120,
    overscan: 8,
  });

  useEffect(() => {
    if (!socket) return;
    socket.emit("conversation:join", { conversationId });
    return () => {
      socket.emit("conversation:leave", { conversationId });
    };
  }, [conversationId, socket]);

  useEffect(() => {
    const saved = readDraft(conversationId);
    setDraft(saved.text);
    setPendingFiles(saved.files);
    setReplyTo(saved.reply);
    setEditing(null);
    setEditText("");
    setThreadDraft(null);
    setThreadText("");
    setPollMode(false);
    setFormError(null);
    setCommandNotice(null);
    hydrated.current = false;
    return () => {
      writeDraft(conversationId, { text: draftRef.current, files: filesRef.current, reply: replyRef.current });
    };
  }, [conversationId]);

  useEffect(() => {
    if (!hydrated.current) {
      hydrated.current = true;
      return;
    }
    writeDraft(conversationId, { text: draft, files: pendingFiles, reply: replyTo });
  }, [conversationId, draft, pendingFiles, replyTo]);

  const lastMessage = messages[messages.length - 1];
  useEffect(() => {
    if (!lastMessage || lastMessage.author.id === me?.id) return;
    void api.markRead(conversationId, lastMessage.id).then(() => {
      void queryClient.invalidateQueries({ queryKey: ["community"] });
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      void queryClient.invalidateQueries({ queryKey: ["threads"] });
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

  async function postOptimistic(snapshot: { content: string | null; files: AttachmentView[]; reply: DraftReply | null }) {
    const localId = crypto.randomUUID();
    usePending.getState().add({
      localId,
      conversationId,
      content: snapshot.content,
      files: snapshot.files,
      reply: snapshot.reply,
      status: "sending",
      error: null,
      createdAt: new Date().toISOString(),
    });
    stickRef.current = true;
    try {
      const message = await api.sendMessage(conversationId, {
        content: snapshot.content || undefined,
        replyToId: snapshot.reply?.id,
        attachmentIds: snapshot.files.length > 0 ? snapshot.files.map((file) => file.id) : undefined,
      });
      appendMessage(queryClient, message);
      usePending.getState().remove(localId);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      void queryClient.invalidateQueries({ queryKey: ["community"] });
    } catch (error) {
      usePending.getState().markFailed(
        localId,
        error instanceof ApiError && error.status === 429 ? "You're sending messages too quickly." : errorText(error, "The message was not saved."),
      );
    }
  }

  function retryPending(item: PendingMessage) {
    usePending.getState().remove(item.localId);
    void postOptimistic({ content: item.content, files: item.files, reply: item.reply });
  }

  function discardPending(item: PendingMessage) {
    usePending.getState().remove(item.localId);
    setDraft((current) => current || item.content || "");
    setPendingFiles((current) => (current.length > 0 ? current : item.files));
    setReplyTo((current) => current ?? item.reply);
  }

  async function send() {
    if (sendLock.current || uploading > 0) return;
    sendLock.current = true;
    setSending(true);
    setFormError(null);
    try {
      if (editing) {
        const content = editText.trim();
        if (!content) return;
        const message = await api.editMessage(conversationId, editing.id, content);
        appendMessage(queryClient, message);
        setEditing(null);
        setEditText("");
      } else if (pollMode) {
        const question = draft.trim();
        const options = pollOptions.map((option) => option.trim()).filter(Boolean);
        if (!question || options.length < 2) {
          setFormError("A poll needs a question and at least two choices.");
          return;
        }
        const message = await api.createPoll(conversationId, { question, options });
        appendMessage(queryClient, message);
        draftRef.current = "";
        setDraft("");
        setPollOptions(["", ""]);
        setPollMode(false);
        stickRef.current = true;
      } else if (threadDraft) {
        const content = threadText.trim();
        if (!content) return;
        const created = await api.createThread(conversationId, threadDraft.id, content);
        setThreadDraft(null);
        setThreadText("");
        onOpenThread?.(created.threadId);
      } else {
        const content = draftRef.current.trim();
        const files = filesRef.current;
        const reply = replyRef.current;
        if (!content && files.length === 0) return;
        const slash =
          commandsCommunityId && files.length === 0 && !reply
            ? /^\/([a-z0-9_-]{1,32})(?:\s+([\s\S]*))?$/i.exec(content)
            : null;
        if (slash) {
          if (commandQuery.isLoading) {
            setFormError("Commands are still loading.");
            return;
          }
          const name = slash[1]?.toLowerCase() ?? "";
          const hits = (commandQuery.data?.commands ?? []).filter((command) => command.name === name);
          if (hits.length === 1 && hits[0]) {
            await api.invokeCommand(conversationId, {
              name,
              argument: slash[2]?.trim() || undefined,
              botId: hits[0].botId,
            });
            draftRef.current = "";
            setDraft("");
            setCommandNotice(`Sent /${name}. The bot answers in this channel.`);
            return;
          }
          if (hits.length > 1) {
            setFormError("More than one bot has that command. Pick one from the list.");
            return;
          }
        }
        draftRef.current = "";
        filesRef.current = [];
        replyRef.current = null;
        setReplyTo(null);
        setPendingFiles([]);
        setDraft("");
        void postOptimistic({ content: content || null, files, reply });
      }
    } catch (error) {
      setFormError(
        error instanceof ApiError && error.status === 429
          ? "You're sending messages too quickly."
          : errorText(error, "The message was not saved."),
      );
    } finally {
      sendLock.current = false;
      setSending(false);
    }
  }

  async function addFiles(list: File[]) {
    const room = 4 - filesRef.current.length;
    const accepted = list.filter((file) => attachmentUploadName(file)).slice(0, room);
    if (accepted.length === 0) {
      if (list.length > 0 && filesRef.current.length >= 4) setFormError("A message can hold 4 files.");
      else if (list.length > 0) setFormError("Use a PNG, JPEG, GIF, WebP, PDF, or plain text file.");
      return;
    }
    if (accepted.length < list.length) setFormError("Some files were skipped. A message can hold 4 files of the accepted types.");
    else setFormError(null);
    setUploading((count) => count + accepted.length);
    try {
      for (const file of accepted) {
        const filename = attachmentUploadName(file);
        if (!filename) continue;
        try {
          const uploaded = await api.uploadAttachment(conversationId, file, filename);
          setPendingFiles((current) => (current.some((item) => item.id === uploaded.id) ? current : [...current, uploaded].slice(0, 4)));
        } catch (error) {
          setFormError(errorText(error, "The file was not uploaded."));
        }
      }
    } finally {
      setUploading((count) => Math.max(0, count - accepted.length));
    }
  }

  function onDraft(value: string) {
    setDraft(value);
    setCommandNotice(null);
    socket?.emit("typing:start", { conversationId });
  }

  const typing = notices.filter(
    (notice) => notice.conversationId === conversationId && notice.until > Date.now() && notice.userId !== me?.id,
  );
  const canSend = conversation.data?.canSend !== false;
  const muted = conversation.data?.muted === true;

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {onBack ? (
              <button type="button" className="text-sm text-accent" onClick={onBack}>
                Back
              </button>
            ) : null}
            <h1 className="truncate text-base font-semibold">{title}</h1>
          </div>
          {subtitle ? <p className="truncate text-xs text-muted">{subtitle}</p> : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            void api.setMuted(conversationId, !muted).then(() => {
              void queryClient.invalidateQueries({ queryKey: ["conversation", conversationId] });
            });
          }}
        >
          {muted ? "Unmute" : "Mute"}
        </Button>
      </header>
      {call ? <CallJoin conversationId={conversationId} kind={call.kind} title={call.title} /> : null}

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
                    mine={message.author.id === me?.id && !message.webhook}
                    selfId={me?.id}
                    narrow={narrow}
                    onReply={() => {
                      setEditing(null);
                      setEditText("");
                      setThreadDraft(null);
                      setReplyTo({ id: message.id, authorName: message.author.displayName });
                    }}
                    onEdit={() => {
                      setReplyTo(null);
                      setThreadDraft(null);
                      setEditing(message);
                      setEditText(message.content ?? "");
                    }}
                    onDelete={() => {
                      if (!window.confirm("Delete this message? It will show as deleted.")) return;
                      void api.deleteMessage(conversationId, message.id).catch((error: unknown) => {
                        setFormError(errorText(error, "The message was not deleted."));
                      });
                    }}
                    onReact={(emoji) => {
                      const mineReaction = message.reactions.find((reaction) => reaction.emoji === emoji)?.userIds.includes(me?.id ?? "");
                      const action = mineReaction
                        ? api.unreact(conversationId, message.id, emoji)
                        : api.react(conversationId, message.id, emoji);
                      void action
                        .then((result) => patchReactions(queryClient, conversationId, message.id, result.reactions))
                        .catch((error: unknown) => setFormError(errorText(error, "The reaction was not saved.")));
                    }}
                    onBookmark={() => {
                      const action = message.bookmarked ? api.unbookmark(message.id) : api.bookmark(message.id);
                      void action
                        .then(() => {
                          setBookmarked(queryClient, conversationId, message.id, !message.bookmarked);
                          void queryClient.invalidateQueries({ queryKey: ["bookmarks"] });
                        })
                        .catch((error: unknown) => setFormError(errorText(error, "The bookmark was not saved.")));
                    }}
                    onThread={() => {
                      if (message.thread) onOpenThread?.(message.thread.id);
                      else if (onOpenThread) {
                        setReplyTo(null);
                        setEditing(null);
                        setThreadDraft(message);
                        setThreadText("");
                      }
                    }}
                    showThread={Boolean(onOpenThread)}
                    onVote={(optionId) => {
                      if (!message.poll) return;
                      void api
                        .votePoll(message.poll.id, optionId)
                        .then((poll) => applyPoll(queryClient, conversationId, poll))
                        .catch((error: unknown) => {
                          setFormError(errorText(error, "The vote was not saved."));
                        });
                    }}
                    onClosePoll={() => {
                      if (!message.poll) return;
                      void api
                        .closePoll(message.poll.id)
                        .then((poll) => applyPoll(queryClient, conversationId, poll))
                        .catch((error: unknown) => {
                          setFormError(errorText(error, "The poll was not closed."));
                        });
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="composer-dock border-t px-4 pt-3">
        {typing.length > 0 ? (
          <p className="mb-2 text-xs text-muted">{typing.map((notice) => notice.displayName).join(", ")} is typing…</p>
        ) : null}
        {replyTo ? (
          <p className="mb-2 text-xs text-muted">
            Replying to {replyTo.authorName}.{" "}
            <button type="button" className="underline" onClick={() => setReplyTo(null)}>
              Cancel
            </button>
          </p>
        ) : null}
        {threadDraft ? (
          <p className="mb-2 text-xs text-muted">
            Starting a thread on {threadDraft.author.displayName}'s message.{" "}
            <button type="button" className="underline" onClick={() => setThreadDraft(null)}>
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
                setEditText("");
              }}
            >
              Cancel
            </button>
          </p>
        ) : null}
        {pendingFiles.length > 0 ? (
          <ul className="mb-2 space-y-1 text-xs text-muted">
            {pendingFiles.map((file) => (
              <li key={file.id} className="flex items-center justify-between gap-2">
                <span className="truncate">{file.filename}</span>
                <button type="button" className="underline" onClick={() => setPendingFiles((current) => current.filter((item) => item.id !== file.id))}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {pending.length > 0 ? (
          <ul className="mb-3 max-h-40 space-y-2 overflow-y-auto" aria-label="Messages being sent">
            {pending.map((item) => (
              <li key={item.localId} className="rounded-md border px-3 py-2">
                <p className="text-xs text-muted">{item.status === "sending" ? "Sending…" : item.error || "Not sent."}</p>
                {item.content ? (
                  <div className="mt-1">
                    <MarkdownBody source={item.content} />
                  </div>
                ) : null}
                {item.files.length > 0 ? <p className="mt-1 text-xs text-muted">{item.files.map((file) => file.filename).join(", ")}</p> : null}
                {item.status === "failed" ? (
                  <div className="mt-2 flex gap-2">
                    <Button type="button" size="sm" onClick={() => retryPending(item)}>
                      Retry
                    </Button>
                    <Button type="button" variant="secondary" size="sm" onClick={() => discardPending(item)}>
                      Discard
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {canSend ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
            onDragEnter={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={(event) => {
              if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
              setDragging(false);
            }}
            onDrop={(event: ReactDragEvent<HTMLFormElement>) => {
              event.preventDefault();
              setDragging(false);
              if (editing || threadDraft) return;
              void addFiles(Array.from(event.dataTransfer.files));
            }}
            className={dragging ? "rounded-md ring-2 ring-ring" : undefined}
          >
            {pollMode ? (
              <div className="mb-2 space-y-2">
                {pollOptions.map((option, index) => (
                  <input
                    key={index}
                    value={option}
                    onChange={(event) =>
                      setPollOptions((current) => current.map((item, itemIndex) => (itemIndex === index ? event.target.value : item)))
                    }
                    placeholder={`Choice ${index + 1}`}
                    className="w-full rounded-md border bg-surface px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`Choice ${index + 1}`}
                  />
                ))}
                {pollOptions.length < 8 ? (
                  <button type="button" className="text-xs text-accent" onClick={() => setPollOptions((current) => [...current, ""])}>
                    Add a choice
                  </button>
                ) : null}
              </div>
            ) : null}
            {slashSuggestions(draft, commandQuery.data?.commands).length > 0 && !threadDraft && !pollMode ? (
              <ul className="mb-2 space-y-1" aria-label="Slash commands">
                {slashSuggestions(draft, commandQuery.data?.commands).map((command) => (
                  <li key={command.id}>
                    <button
                      type="button"
                      className="w-full rounded-md px-2 py-1 text-left text-sm hover:bg-surface"
                      onClick={() => setDraft(`/${command.name} `)}
                    >
                      <span className="font-mono">/{command.name}</span>
                      <span className="ml-2 text-muted">{command.description}</span>
                      {command.botName ? <span className="ml-2 text-xs text-muted">{command.botName}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {commandNotice ? <p className="mb-2 text-sm text-muted">{commandNotice}</p> : null}
            <textarea
              value={threadDraft ? threadText : editing ? editText : draft}
              onChange={(event) => {
                if (threadDraft) setThreadText(event.target.value);
                else if (editing) setEditText(event.target.value);
                else onDraft(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && enterSends) {
                  event.preventDefault();
                  void send();
                }
              }}
              onPaste={(event) => {
                const files = Array.from(event.clipboardData.files);
                if (files.length === 0 || editing || threadDraft) return;
                event.preventDefault();
                void addFiles(files);
              }}
              rows={2}
              maxLength={4000}
              enterKeyHint={enterSends ? "send" : "enter"}
              placeholder={threadDraft ? "First reply in the thread" : pollMode ? "Poll question" : "Write a message"}
              className="w-full resize-none rounded-md border bg-surface px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={threadDraft ? "Thread reply" : pollMode ? "Poll question" : "Message"}
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                <span>{enterSends ? "Enter sends. Shift+Enter adds a line." : "Enter adds a line. Send posts the message."}</span>
                {dragging ? <span>Drop to attach</span> : null}
                {uploading > 0 ? <span>Uploading…</span> : null}
                {!editing && !threadDraft ? (
                  <>
                    <button type="button" className="min-h-11 text-accent" onClick={() => fileRef.current?.click()}>
                      Attach
                    </button>
                    <button
                      type="button"
                      className="min-h-11 text-accent"
                      onClick={() => {
                        setPollMode((value) => !value);
                        setReplyTo(null);
                      }}
                    >
                      {pollMode ? "Cancel poll" : "Poll"}
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      className="hidden"
                      multiple
                      accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,image/png,image/jpeg,image/gif,image/webp,application/pdf,text/plain"
                      onChange={(event) => {
                        const files = Array.from(event.target.files ?? []);
                        event.target.value = "";
                        void addFiles(files);
                      }}
                    />
                  </>
                ) : null}
              </div>
              <Button type="submit" disabled={sending || uploading > 0}>
                {uploading > 0 ? "Uploading…" : sending ? "Sending…" : editing ? "Save" : threadDraft ? "Start thread" : pollMode ? "Create poll" : "Send"}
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
  selfId,
  narrow,
  showThread,
  onReply,
  onEdit,
  onDelete,
  onReact,
  onBookmark,
  onThread,
  onVote,
  onClosePoll,
}: {
  message: MessageView;
  mine: boolean;
  selfId?: string;
  narrow: boolean;
  showThread: boolean;
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onReact: (emoji: string) => void;
  onBookmark: () => void;
  onThread: () => void;
  onVote: (optionId: string) => void;
  onClosePoll: () => void;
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
          {message.webhook ? <span className="ml-2 text-[10px] font-medium uppercase text-muted">Webhook</span> : null}
          {!message.webhook && message.author.bot ? <span className="ml-2 text-[10px] font-medium uppercase text-muted">Bot</span> : null}
        </span>
        <time className="text-[11px] text-muted" dateTime={message.createdAt}>
          {when}
        </time>
        {message.editedAt && !message.deleted ? <span className="text-[11px] text-muted">edited</span> : null}
        {message.bookmarked ? <span className="text-[11px] text-accent">saved</span> : null}
      </div>
      {message.replyTo ? (
        <p className="mt-1 border-l-2 border-accent/60 pl-2 text-xs text-muted">
          {message.replyTo.authorName}: {message.replyTo.excerpt ?? "Deleted message"}
        </p>
      ) : null}
      {message.deleted || (message.content == null && message.attachments.length === 0) ? (
        <p className="mt-1 text-sm italic text-muted">Message deleted.</p>
      ) : message.content ? (
        <div className="mt-1">
          <MarkdownBody source={message.content} />
        </div>
      ) : null}
      {message.attachments.length > 0 ? (
        <ul className="mt-2 space-y-2">
          {message.attachments.map((file) => (
            <li key={file.id}>
              {file.contentType.startsWith("image/") ? (
                <a href={file.url} target="_blank" rel="noreferrer">
                  <img src={file.url} alt={file.filename} className="max-h-48 max-w-full rounded-md border" />
                </a>
              ) : (
                <a href={file.url} className="text-sm text-accent underline" download={file.filename}>
                  {file.filename}
                </a>
              )}
              <p className="text-[11px] text-muted">Not scanned for malware.</p>
            </li>
          ))}
        </ul>
      ) : null}
      {message.poll ? (
        <div className="mt-2 max-w-md rounded-md border bg-surface px-3 py-2">
          <p className="text-sm font-medium">{message.poll.question}</p>
          <ul className="mt-2 space-y-1">
            {message.poll.options.map((option) => {
              const selected = message.poll?.myOptionId === option.id;
              return (
                <li key={option.id}>
                  <button
                    type="button"
                    disabled={message.poll?.closed}
                    onClick={() => onVote(option.id)}
                    className={`flex w-full items-center justify-between rounded-md border px-2 py-1 text-left text-sm ${selected ? "border-accent" : "border-transparent bg-surface-2"}`}
                  >
                    <span>{option.label}</span>
                    <span className="text-xs text-muted">{option.count}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[11px] text-muted">
            {message.poll.closed ? "Closed. Votes are no longer accepted." : "You can change your vote until this poll is closed."}
          </p>
          {!message.poll.closed && mine ? (
            <button type="button" className="mt-1 text-xs text-accent" onClick={onClosePoll}>
              Close poll
            </button>
          ) : null}
        </div>
      ) : null}
      {message.reactions.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {message.reactions.map((reaction) => {
            const selected = selfId ? reaction.userIds.includes(selfId) : false;
            return (
              <button
                key={reaction.emoji}
                type="button"
                onClick={() => onReact(reaction.emoji)}
                className={`rounded-full border px-2 py-0.5 text-xs ${selected ? "border-accent" : "border-transparent bg-surface-2"}`}
              >
                {reaction.emoji} {reaction.count}
              </button>
            );
          })}
        </div>
      ) : null}
      {!message.deleted ? (
        <MessageActions narrow={narrow}>
          {REACTIONS.map((emoji) => (
            <button key={emoji} type="button" className="hover:text-foreground" onClick={() => onReact(emoji)} aria-label={`React ${emoji}`}>
              {emoji}
            </button>
          ))}
          <button type="button" className="hover:text-foreground" onClick={onReply}>
            Reply
          </button>
          {showThread ? (
            <button type="button" className="hover:text-foreground" onClick={onThread}>
              {message.thread ? `Thread · ${message.thread.replyCount}${message.thread.unreadCount > 0 ? ` · ${message.thread.unreadCount} new` : ""}` : "Thread"}
            </button>
          ) : null}
          <button type="button" className="hover:text-foreground" onClick={onBookmark}>
            {message.bookmarked ? "Unsave" : "Save"}
          </button>
          {!mine ? <ReportMessage messageId={message.id} /> : null}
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
        </MessageActions>
      ) : null}
    </article>
  );
}

function MessageActions({ narrow, children }: { narrow: boolean; children: ReactNode }) {
  if (!narrow) return <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted">{children}</div>;
  return (
    <details className="mt-1 text-sm text-muted">
      <summary className="flex min-h-11 cursor-pointer items-center">Actions</summary>
      <div className="flex flex-wrap gap-2 pb-2 [&_button]:min-h-11 [&_button]:px-2">{children}</div>
    </details>
  );
}

function ReportMessage({ messageId }: { messageId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (sent) return <span className="text-accent">Reported</span>;
  if (!open) {
    return (
      <button type="button" className="hover:text-foreground" onClick={() => setOpen(true)}>
        Report
      </button>
    );
  }
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        void api
          .createReport({ targetType: "message", messageId, reason })
          .then(() => {
            setSent(true);
            setOpen(false);
          })
          .catch((caught: unknown) => setError(errorText(caught, "The report was not filed.")));
      }}
    >
      <input
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        aria-label="Report reason"
        placeholder="Reason"
        maxLength={500}
        className="h-7 rounded-md border bg-surface px-2 text-xs text-foreground"
      />
      <button type="submit" className="hover:text-foreground" disabled={reason.trim().length === 0}>
        Send report
      </button>
      {error ? <span className="text-danger">{error}</span> : null}
    </form>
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

function slashSuggestions(draft: string, commands: SlashCommandView[] | undefined): SlashCommandView[] {
  const match = /^\/([a-z0-9_-]*)$/i.exec(draft.trim());
  if (!match || !commands) return [];
  const prefix = (match[1] ?? "").toLowerCase();
  return commands.filter((command) => command.name.startsWith(prefix)).slice(0, 8);
}
