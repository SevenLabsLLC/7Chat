import type { PublicProfile } from "@7chat/types";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { EmojiPicker } from "@/components/messages/EmojiPicker";
import { MarkdownBody } from "@/components/messages/MarkdownBody";
import { MentionSuggestions } from "@/components/messages/MentionSuggestions";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { activeMention, applyMention, insertText } from "@/lib/composer-text";
import { filterMentionPeople } from "@/lib/mentions";
import { useRealtime } from "@/lib/realtime";
import { useMatchMedia } from "@/lib/use-media";

export function ForumComposer({
  conversationId,
  value,
  onChange,
  onSubmit,
  pending,
  disabled,
  submitLabel,
  pendingLabel,
  placeholder,
  ariaLabel,
  required,
  maxLength = 4000,
}: {
  conversationId: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  pending: boolean;
  disabled?: boolean;
  submitLabel: string;
  pendingLabel: string;
  placeholder: string;
  ariaLabel: string;
  required?: boolean;
  maxLength?: number;
}) {
  const { socket } = useRealtime();
  const enterSends = useMatchMedia("(min-width: 768px) and (pointer: fine)");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const emojiButtonRef = useRef<HTMLButtonElement>(null);
  const emojiPanelRef = useRef<HTMLDivElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [mentionDismissed, setMentionDismissed] = useState<string | null>(null);
  const mentionListId = useId();
  const mentionQuery = useQuery({
    queryKey: ["mention-candidates", conversationId],
    queryFn: () => api.mentionCandidates(conversationId),
    staleTime: 30_000,
    enabled: Boolean(conversationId),
  });

  useLayoutEffect(() => {
    const caret = pendingCaret.current;
    if (caret == null) return;
    pendingCaret.current = null;
    const node = textareaRef.current;
    if (!node) return;
    const pos = Math.min(caret, node.value.length);
    node.setSelectionRange(pos, pos);
  }, [value]);

  useEffect(() => {
    if (!emojiOpen) return;
    function onPointer(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (emojiPanelRef.current?.contains(target) || emojiButtonRef.current?.contains(target)) return;
      setEmojiOpen(false);
    }
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setEmojiOpen(false);
      textareaRef.current?.focus();
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [emojiOpen]);

  const mention = activeMention(value, selection.end);
  const mentionToken = mention ? `${mention.start}:${mention.query}` : null;
  const mentionMatches = filterMentionPeople(mentionQuery.data?.people ?? [], mention?.query ?? "");
  const mentionOpen = mention != null && mentionToken !== mentionDismissed;
  const [trackedMention, setTrackedMention] = useState(mentionToken);
  if (mentionToken !== trackedMention) {
    setTrackedMention(mentionToken);
    setMentionIndex(0);
  }

  function rememberSelection(node: HTMLTextAreaElement) {
    setSelection({ start: node.selectionStart ?? 0, end: node.selectionEnd ?? 0 });
  }

  function placeCaret(nextValue: string, caret: number) {
    pendingCaret.current = caret;
    onChange(nextValue);
    setSelection({ start: caret, end: caret });
  }

  function insertEmoji(emoji: string) {
    const result = insertText(value, selection.start, selection.end, emoji, maxLength);
    placeCaret(result.value, result.caret);
  }

  function acceptMention(username: string) {
    if (!mention) return;
    const result = applyMention(value, mention.start, selection.end, username);
    placeCaret(result.value, result.caret);
    setMentionDismissed(null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const activeIndex = Math.min(mentionIndex, Math.max(mentionMatches.length - 1, 0));
    if (mentionOpen && event.key === "Escape") {
      event.preventDefault();
      setMentionDismissed(mentionToken);
      return;
    }
    if (mentionOpen && mentionMatches.length > 0 && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setMentionIndex((activeIndex + delta + mentionMatches.length) % mentionMatches.length);
      return;
    }
    if (mentionOpen && mentionQuery.isLoading && mentionMatches.length === 0 && event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      return;
    }
    if (mentionOpen && mentionMatches.length > 0 && ((event.key === "Enter" && !event.shiftKey) || (event.key === "Tab" && !event.shiftKey))) {
      event.preventDefault();
      const person = mentionMatches[activeIndex] as PublicProfile | undefined;
      if (person) acceptMention(person.username);
      return;
    }
    if (emojiOpen && event.key === "Escape") {
      event.preventDefault();
      setEmojiOpen(false);
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && enterSends) {
      event.preventDefault();
      onSubmit();
    }
  }

  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {previewing ? (
        <div className="mb-2 max-h-40 overflow-y-auto rounded-md border bg-surface px-3 py-2" aria-label="Message preview">
          {value.trim() ? <MarkdownBody source={value} /> : <p className="text-sm text-muted">Nothing to preview yet.</p>}
        </div>
      ) : null}
      {mentionOpen ? (
        <MentionSuggestions
          id={mentionListId}
          people={mentionMatches}
          activeIndex={Math.min(mentionIndex, Math.max(mentionMatches.length - 1, 0))}
          loading={mentionQuery.isLoading}
          failed={mentionQuery.isError}
          onHover={setMentionIndex}
          onPick={(person) => acceptMention(person.username)}
        />
      ) : null}
      <div className="relative">
        {emojiOpen ? (
          <div ref={emojiPanelRef} className="absolute bottom-full left-0 right-0 z-20 mb-2" role="dialog" aria-label="Emoji">
            <EmojiPicker onPick={insertEmoji} />
          </div>
        ) : null}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            rememberSelection(event.target);
            socket?.emit("typing:start", { conversationId });
          }}
          onSelect={(event) => rememberSelection(event.currentTarget)}
          onKeyDown={onKeyDown}
          rows={3}
          maxLength={maxLength}
          required={required}
          enterKeyHint={enterSends ? "send" : "enter"}
          placeholder={placeholder}
          aria-label={ariaLabel}
          aria-autocomplete="list"
          aria-controls={mentionOpen ? mentionListId : undefined}
          aria-expanded={mentionOpen}
          className="w-full resize-none rounded-md border bg-surface px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
          <span>{enterSends ? "Enter sends. Shift+Enter adds a line." : "Enter adds a line. The button posts."}</span>
          <button
            ref={emojiButtonRef}
            type="button"
            className="min-h-11 text-accent"
            aria-expanded={emojiOpen}
            aria-haspopup="dialog"
            onClick={() => setEmojiOpen((open) => !open)}
          >
            Emoji
          </button>
          <button type="button" className="min-h-11 text-accent" aria-pressed={previewing} onClick={() => setPreviewing((open) => !open)}>
            {previewing ? "Hide preview" : "Preview"}
          </button>
        </div>
        <Button type="submit" disabled={pending || disabled || value.trim().length === 0}>
          {pending ? pendingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}
