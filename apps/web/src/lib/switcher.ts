/** Places the signed-in user can already open from the community, channel, and conversation lists. */

export const PLACE_LIMIT = 40;

export interface SwitchCommunityInput {
  id: string;
  name: string;
  visibility: "public" | "private";
}

export interface SwitchChannelInput {
  id: string;
  name: string;
  topic: string;
  type: "text" | "forum" | "voice";
  restricted: boolean;
  position: number;
}

export interface SwitchMemberInput {
  id: string;
  username: string;
  displayName: string;
}

export interface SwitchConversationInput {
  id: string;
  kind: "dm" | "group";
  name: string | null;
  members: SwitchMemberInput[];
}

export interface SwitchPlace {
  id: string;
  kind: "community" | "channel" | "conversation";
  badge: string;
  title: string;
  hint: string;
  href: string;
  search: string;
}

export interface FilteredPlaces {
  places: SwitchPlace[];
  truncated: boolean;
}

export function buildPlaces(input: {
  communities: SwitchCommunityInput[];
  communityChannels: Array<{ communityId: string; channels: SwitchChannelInput[] }>;
  conversations: SwitchConversationInput[];
  selfId?: string;
}): SwitchPlace[] {
  const channelsByCommunity = new Map(input.communityChannels.map((entry) => [entry.communityId, entry.channels]));
  const places: SwitchPlace[] = [];
  for (const community of input.communities) {
    places.push(communityPlace(community));
    const channels = [...(channelsByCommunity.get(community.id) ?? [])].sort(
      (left, right) => left.position - right.position || left.name.localeCompare(right.name),
    );
    for (const channel of channels) places.push(channelPlace(community, channel));
  }
  for (const conversation of input.conversations) places.push(conversationPlace(conversation, input.selfId));
  return places;
}

export function filterPlaces(places: SwitchPlace[], query: string, limit = PLACE_LIMIT): FilteredPlaces {
  const terms = queryTerms(query);
  const raw = terms.join(" ");
  const matched =
    terms.length === 0
      ? places.map((place, index) => ({ place, index, score: 1 }))
      : places
          .map((place, index) => ({ place, index, score: scorePlace(place, terms, raw) }))
          .filter((item) => item.score >= 0)
          .sort((left, right) => left.score - right.score || left.index - right.index);
  return {
    places: matched.slice(0, limit).map((item) => item.place),
    truncated: matched.length > limit,
  };
}

export function isQuickSwitcherChord(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat?: boolean;
  isComposing?: boolean;
}): boolean {
  if (event.repeat || event.isComposing || event.altKey || event.shiftKey) return false;
  if (!event.ctrlKey && !event.metaKey) return false;
  if (event.ctrlKey && event.metaKey) return false;
  return event.key === "k" || event.key === "K";
}

export function shortcutLabel(platform: string): string {
  return /Mac|iPhone|iPad|iPod/.test(platform) ? "⌘K" : "Ctrl+K";
}

function communityPlace(community: SwitchCommunityInput): SwitchPlace {
  const title = community.name;
  return {
    id: `community:${community.id}`,
    kind: "community",
    badge: "Community",
    title,
    hint: community.visibility === "private" ? "Private community" : "Public community",
    href: `/c/${community.id}`,
    search: title.toLowerCase(),
  };
}

function channelPlace(community: SwitchCommunityInput, channel: SwitchChannelInput): SwitchPlace {
  const typeLabel = channel.type === "voice" ? "Voice" : channel.type === "forum" ? "Forum" : "Text";
  const badge = typeLabel;
  const hint = `${community.name} · ${channel.restricted ? "Private " : ""}${typeLabel.toLowerCase()}`;
  return {
    id: `channel:${channel.id}`,
    kind: "channel",
    badge,
    title: channel.name,
    hint,
    href: `/c/${community.id}/channels/${channel.id}`,
    search: `${community.name} ${channel.name} ${channel.topic} ${typeLabel} ${channel.restricted ? "private" : ""}`.toLowerCase(),
  };
}

function conversationPlace(conversation: SwitchConversationInput, selfId?: string): SwitchPlace {
  const others = conversation.members.filter((member) => member.id !== selfId);
  const people = others.length > 0 ? others : conversation.members;
  const title = conversation.name?.trim() || people.map((member) => member.displayName).join(", ") || "Conversation";
  const group = conversation.kind === "group";
  const who = people.map((member) => `${member.displayName} ${member.username}`).join(" ");
  return {
    id: `conversation:${conversation.id}`,
    kind: "conversation",
    badge: group ? "Group" : "Direct",
    title,
    hint: group ? "Group conversation" : "Direct message",
    href: `/dm/${conversation.id}`,
    search: `${title} ${who} ${group ? "group" : "direct"}`.toLowerCase(),
  };
}

function queryTerms(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.replace(/^#+/, ""))
    .filter(Boolean);
}

function scorePlace(place: SwitchPlace, terms: string[], raw: string): number {
  if (!terms.every((term) => place.search.includes(term))) return -1;
  const title = place.title.toLowerCase();
  if (title === raw) return 0;
  if (title.startsWith(raw)) return 1;
  if (title.includes(raw)) return 2;
  if (terms.every((term) => title.includes(term))) return 3;
  return 4;
}
