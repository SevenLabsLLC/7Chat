import type { SearchHit } from "@7chat/types";
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { MarkdownBody } from "@/components/messages/MarkdownBody";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { channelMessagePath, conversationMessagePath } from "@/lib/message-path";
import { errorText } from "@/lib/errors";

export function SearchPanel() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const initial = params.get("q") ?? "";
  const scope = params.get("scope") === "dm" ? "dm" : params.get("scope") === "community" ? "community" : undefined;
  const communityId = params.get("communityId") ?? undefined;
  const [draft, setDraft] = useState(initial);
  const query = useQuery({
    queryKey: ["search", initial, scope, communityId],
    queryFn: () => api.search({ q: initial, scope, communityId }),
    enabled: initial.trim().length > 0,
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const next = new URLSearchParams();
    if (draft.trim()) next.set("q", draft.trim());
    if (scope) next.set("scope", scope);
    if (communityId) next.set("communityId", communityId);
    navigate(`/search?${next.toString()}`);
  }

  return (
    <section className="min-h-0 flex-1 overflow-y-auto px-4 py-6">
      <h1 className="text-xl font-semibold">Search</h1>
      <p className="mt-1 text-sm text-muted">Messages in communities and conversations you can read. Results come from the server.</p>
      <form onSubmit={submit} className="mt-4 flex gap-2">
        <Input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Search messages" aria-label="Search messages" />
        <Button type="submit">Search</Button>
      </form>
      {initial.trim().length === 0 ? <p className="mt-6 text-sm text-muted">Enter a word to search.</p> : null}
      {query.isLoading ? <p className="mt-6 text-sm text-muted">Searching…</p> : null}
      {query.isError ? (
        <div className="mt-6">
          <p className="text-sm text-danger">{errorText(query.error, "Search failed.")}</p>
          <Button className="mt-3" type="button" variant="secondary" size="sm" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : null}
      {query.data && query.data.hits.length === 0 ? <p className="mt-6 text-sm text-muted">No messages matched.</p> : null}
      <ul className="mt-4 space-y-3">
        {query.data?.hits.map((hit) => (
          <li key={hit.message.id}>
            <button type="button" onClick={() => navigate(targetFor(hit))} className="w-full rounded-md border px-3 py-2 text-left hover:bg-surface">
              <p className="text-xs text-muted">
                {hit.message.author.displayName}
                {hit.kind === "thread" ? " · thread" : hit.kind === "dm" ? " · direct message" : ""}
              </p>
              <div className="mt-1">
                {hit.message.content ? <MarkdownBody source={hit.message.content} /> : <p className="text-sm text-muted">Attachment</p>}
              </div>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function targetFor(hit: SearchHit): string {
  if (hit.channelId && hit.communityId) {
    return channelMessagePath(hit.communityId, hit.channelId, {
      threadId: hit.kind === "thread" ? hit.conversationId : null,
      messageId: hit.message.id,
    });
  }
  return conversationMessagePath(hit.conversationId, hit.message.id);
}
