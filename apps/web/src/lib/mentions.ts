import type { PublicProfile } from "@7chat/types";

/** People in this conversation whose name matches the characters after @. */
export function filterMentionPeople(people: PublicProfile[], query: string): PublicProfile[] {
  const needle = query.trim().toLowerCase();
  const scored = people.flatMap((person) => {
    const username = person.username.toLowerCase();
    const display = person.displayName.toLowerCase();
    let rank = 2;
    if (!needle) rank = 2;
    else if (username.startsWith(needle)) rank = 0;
    else if (display.startsWith(needle)) rank = 1;
    else if (username.includes(needle) || display.includes(needle)) rank = 2;
    else return [];
    return [{ person, rank }];
  });
  scored.sort(
    (a, b) => a.rank - b.rank || a.person.username.localeCompare(b.person.username) || a.person.id.localeCompare(b.person.id),
  );
  return scored.slice(0, 8).map((row) => row.person);
}
