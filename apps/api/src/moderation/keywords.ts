/** Lowercase substring match. This is a keyword list, not a classifier. */
export function normalizeKeyword(phrase: string): string {
  return phrase.trim().toLowerCase().replace(/\s+/g, " ");
}

export function keywordHit(content: string, phrases: readonly string[]): string | null {
  const haystack = content.toLowerCase();
  for (const phrase of phrases) {
    if (phrase.length > 0 && haystack.includes(phrase)) return phrase;
  }
  return null;
}

export function excerptForAudit(content: string): string {
  const flat = content.replace(/\s+/g, " ").trim();
  if (flat.length <= 80) return flat;
  return `${flat.slice(0, 77)}...`;
}
