/** LiveKit room names are derived from ids. They are not secrets. */
export function channelRoomName(channelId: string): string {
  return `ch-${channelId}`;
}

export function conversationRoomName(conversationId: string): string {
  return `cv-${conversationId}`;
}

export const VOICE_STALE_MS = 45_000;
