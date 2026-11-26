import type { PublicProfile } from "@7chat/types";

export function MentionSuggestions({
  id,
  people,
  activeIndex,
  loading,
  failed,
  onHover,
  onPick,
}: {
  id: string;
  people: PublicProfile[];
  activeIndex: number;
  loading: boolean;
  failed: boolean;
  onHover: (index: number) => void;
  onPick: (person: PublicProfile) => void;
}) {
  return (
    <div id={id} className="mb-2 max-h-60 overflow-y-auto rounded-md border bg-surface" role="listbox" aria-label="Mention someone">
      {loading && people.length === 0 ? <p className="px-3 py-2 text-sm text-muted">Loading people…</p> : null}
      {failed && people.length === 0 ? <p className="px-3 py-2 text-sm text-danger">People in this conversation could not be loaded.</p> : null}
      {!loading && !failed && people.length === 0 ? <p className="px-3 py-2 text-sm text-muted">No one here matches.</p> : null}
      {people.map((person, index) => {
        const active = index === activeIndex;
        return (
          <button
            key={person.id}
            id={`${id}-${index}`}
            type="button"
            role="option"
            aria-selected={active}
            className={`flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm ${active ? "bg-surface-2" : ""}`}
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => onHover(index)}
            onClick={() => onPick(person)}
          >
            <span className="truncate font-medium" style={{ color: person.accentColor }}>
              {person.displayName}
              {person.bot ? <span className="ml-2 text-[10px] font-medium uppercase text-muted">Bot</span> : null}
            </span>
            <span className="shrink-0 text-xs text-muted">@{person.username}</span>
          </button>
        );
      })}
    </div>
  );
}
