import { useEffect, useRef, useState } from "react";
import { EMOJI_GROUPS, readRecentEmoji, rememberEmoji, searchEmoji } from "@/lib/emoji-catalog";

export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const [query, setQuery] = useState("");
  const [groupId, setGroupId] = useState(EMOJI_GROUPS[0]?.id ?? "smileys");
  const [recent, setRecent] = useState<string[]>(() => readRecentEmoji());
  const searchRef = useRef<HTMLInputElement>(null);
  const group = EMOJI_GROUPS.find((item) => item.id === groupId) ?? EMOJI_GROUPS[0];
  const results = query.trim() ? searchEmoji(query) : [];

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  function pick(emoji: string) {
    setRecent(rememberEmoji(emoji));
    onPick(emoji);
  }

  return (
    <div className="max-h-[min(22rem,50dvh)] overflow-y-auto rounded-md border bg-surface p-2 shadow-lg">
      <input
        ref={searchRef}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search emoji"
        aria-label="Search emoji"
        className="mb-2 w-full rounded-md border bg-background px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {query.trim() ? (
        results.length > 0 ? (
          <EmojiGrid entries={results.map((entry) => entry.emoji)} labels={new Map(results.map((entry) => [entry.emoji, entry.name]))} onPick={pick} />
        ) : (
          <p className="px-1 py-2 text-sm text-muted">No emoji matches.</p>
        )
      ) : (
        <>
          {recent.length > 0 ? (
            <section className="mb-2">
              <p className="px-1 text-xs font-medium text-muted">Recent</p>
              <EmojiGrid entries={recent} onPick={pick} />
            </section>
          ) : null}
          <div className="mb-2 flex gap-1 overflow-x-auto" role="tablist" aria-label="Emoji categories">
            {EMOJI_GROUPS.map((item) => {
              const selected = item.id === group?.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`min-h-11 shrink-0 rounded-md px-2 text-xs ${selected ? "bg-surface-2 text-foreground" : "text-muted"}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setGroupId(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          {group ? (
            <EmojiGrid entries={group.emoji.map((entry) => entry.emoji)} labels={new Map(group.emoji.map((entry) => [entry.emoji, entry.name]))} onPick={pick} />
          ) : null}
        </>
      )}
    </div>
  );
}

function EmojiGrid({
  entries,
  labels,
  onPick,
}: {
  entries: string[];
  labels?: Map<string, string>;
  onPick: (emoji: string) => void;
}) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-0.5">
      {entries.map((emoji, index) => (
        <button
          key={`${emoji}-${index}`}
          type="button"
          className="grid h-11 place-items-center rounded-md text-xl hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={labels?.get(emoji) ?? emoji}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onPick(emoji)}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}
