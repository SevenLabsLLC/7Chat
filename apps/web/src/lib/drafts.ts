import type { AttachmentView } from "@7chat/types";

export interface DraftReply {
  id: string;
  authorName: string;
}

export interface ComposerDraft {
  text: string;
  files: AttachmentView[];
  reply: DraftReply | null;
}

type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const empty: ComposerDraft = { text: "", files: [], reply: null };

function key(conversationId: string) {
  return `7chat-draft:${conversationId}`;
}

function isAttachment(value: unknown): value is AttachmentView {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<AttachmentView>;
  return (
    typeof row.id === "string" &&
    typeof row.filename === "string" &&
    typeof row.contentType === "string" &&
    typeof row.sizeBytes === "number" &&
    row.scanStatus === "not_scanned" &&
    typeof row.url === "string"
  );
}

function isReply(value: unknown): value is DraftReply {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<DraftReply>;
  return typeof row.id === "string" && typeof row.authorName === "string";
}

export function readDraft(conversationId: string, storage: DraftStorage | null = defaultStorage()): ComposerDraft {
  if (!storage) return empty;
  try {
    const raw = storage.getItem(key(conversationId));
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<ComposerDraft>;
    const files = Array.isArray(parsed.files) ? parsed.files.filter(isAttachment).slice(0, 4) : [];
    return {
      text: typeof parsed.text === "string" ? parsed.text.slice(0, 4000) : "",
      files,
      reply: isReply(parsed.reply) ? parsed.reply : null,
    };
  } catch {
    return empty;
  }
}

export function writeDraft(conversationId: string, draft: ComposerDraft, storage: DraftStorage | null = defaultStorage()) {
  if (!storage) return;
  try {
    if (!draft.text && draft.files.length === 0 && !draft.reply) {
      storage.removeItem(key(conversationId));
      return;
    }
    storage.setItem(
      key(conversationId),
      JSON.stringify({
        text: draft.text.slice(0, 4000),
        files: draft.files.slice(0, 4),
        reply: draft.reply,
      }),
    );
  } catch {
    // Private mode and quota failures leave the in-memory composer intact.
  }
}

function defaultStorage(): DraftStorage | null {
  try {
    return globalThis.sessionStorage;
  } catch {
    return null;
  }
}
