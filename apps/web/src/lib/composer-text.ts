/** Insert text over a caret or selection, staying inside the composer limit. */
export function insertText(
  value: string,
  start: number,
  end: number,
  text: string,
  limit = 4000,
): { value: string; caret: number } {
  const from = Math.max(0, Math.min(start, value.length));
  const to = Math.max(from, Math.min(end, value.length));
  const room = limit - (value.length - (to - from));
  const piece = text.slice(0, Math.max(0, room));
  return {
    value: value.slice(0, from) + piece + value.slice(to),
    caret: from + piece.length,
  };
}

export interface ActiveMention {
  /** Index of the @ that starts the token. */
  start: number;
  query: string;
}

/**
 * The @token touching the caret, if it can still become a username.
 * Emails and tokens that start with a digit are not mentions.
 */
export function activeMention(value: string, caret: number): ActiveMention | null {
  const pos = Math.max(0, Math.min(caret, value.length));
  const match = /(?:^|[^A-Za-z0-9_])@([A-Za-z0-9_]{0,32})$/.exec(value.slice(0, pos));
  const query = match?.[1];
  if (query == null) return null;
  if (query.length > 0 && !/^[A-Za-z]/.test(query)) return null;
  return { start: pos - query.length - 1, query };
}

/** Replace the active @token with @username and a trailing space. */
export function applyMention(
  value: string,
  start: number,
  caret: number,
  username: string,
  limit = 4000,
): { value: string; caret: number } {
  const safe = username.replace(/[^A-Za-z0-9_]/g, "");
  if (!safe) return { value, caret };
  return insertText(value, start, caret, `@${safe} `, limit);
}
