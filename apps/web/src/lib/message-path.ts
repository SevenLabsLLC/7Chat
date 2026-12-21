/** Builds a conversation URL that can also jump to one message. */
export function withMessage(path: string, messageId: string | null | undefined): string {
  if (!messageId) return path;
  const join = path.includes("?") ? "&" : "?";
  return `${path}${join}message=${encodeURIComponent(messageId)}`;
}

export function channelMessagePath(
  communityId: string,
  channelId: string,
  options: { threadId?: string | null; messageId?: string | null } = {},
): string {
  const params = new URLSearchParams();
  if (options.threadId) params.set("thread", options.threadId);
  if (options.messageId) params.set("message", options.messageId);
  const query = params.toString();
  return `/c/${communityId}/channels/${channelId}${query ? `?${query}` : ""}`;
}

export function conversationMessagePath(conversationId: string, messageId?: string | null): string {
  return withMessage(`/dm/${conversationId}`, messageId);
}
