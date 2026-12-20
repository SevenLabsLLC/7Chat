export interface ForumDraft {
  title: string;
  body: string;
}

const empty: ForumDraft = { title: "", body: "" };

function key(id: string) {
  return `7chat-forum-draft:${id}`;
}

export function readForumDraft(id: string, storage: Pick<Storage, "getItem"> | undefined = globalThis.sessionStorage): ForumDraft {
  const raw = storage?.getItem(key(id));
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw) as Partial<ForumDraft>;
    return {
      title: typeof parsed.title === "string" ? parsed.title : "",
      body: typeof parsed.body === "string" ? parsed.body : "",
    };
  } catch {
    return empty;
  }
}

export function writeForumDraft(
  id: string,
  draft: ForumDraft,
  storage: Pick<Storage, "setItem" | "removeItem"> | undefined = globalThis.sessionStorage,
): void {
  if (!storage) return;
  if (!draft.title.trim() && !draft.body.trim()) {
    storage.removeItem(key(id));
    return;
  }
  storage.setItem(key(id), JSON.stringify(draft));
}
