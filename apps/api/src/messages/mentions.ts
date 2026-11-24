const MENTION = /(?:^|[^A-Za-z0-9_])@([A-Za-z][A-Za-z0-9_]{2,31})/g;

export function parseMentionUsernames(content: string): string[] {
  const found = new Set<string>();
  for (const match of content.matchAll(MENTION)) {
    const name = match[1]?.toLowerCase();
    if (name) found.add(name);
  }
  return [...found];
}
