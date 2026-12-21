import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { MarkdownBody } from "@/components/messages/MarkdownBody";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { channelMessagePath, conversationMessagePath } from "@/lib/message-path";
import { errorText } from "@/lib/errors";

export function BookmarksPanel() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["bookmarks"], queryFn: () => api.bookmarks() });

  return (
    <section className="min-h-0 flex-1 overflow-y-auto px-4 py-6">
      <h1 className="text-xl font-semibold">Saved messages</h1>
      <p className="mt-1 text-sm text-muted">Only messages you saved and can still read are listed.</p>
      {query.isLoading ? <p className="mt-6 text-sm text-muted">Loading saved messages…</p> : null}
      {query.isError ? (
        <div className="mt-6">
          <p className="text-sm text-danger">{errorText(query.error, "Saved messages could not be loaded.")}</p>
          <Button className="mt-3" type="button" variant="secondary" size="sm" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : null}
      {query.data && query.data.bookmarks.length === 0 ? <p className="mt-6 text-sm text-muted">No saved messages.</p> : null}
      <ul className="mt-4 space-y-3">
        {query.data?.bookmarks.map((item) => (
          <li key={item.message.id} className="rounded-md border px-3 py-2">
            <button
              type="button"
              className="w-full text-left"
              onClick={() => {
                if (item.communityId && item.channelId) {
                  navigate(
                    channelMessagePath(item.communityId, item.channelId, {
                      threadId: item.kind === "thread" ? item.conversationId : null,
                      messageId: item.message.id,
                    }),
                  );
                } else {
                  navigate(conversationMessagePath(item.conversationId, item.message.id));
                }
              }}
            >
              <p className="text-xs text-muted">{item.message.author.displayName}</p>
              <div className="mt-1">{item.message.content ? <MarkdownBody source={item.message.content} /> : <p className="text-sm text-muted">Attachment</p>}</div>
            </button>
            <button
              type="button"
              className="mt-2 text-xs text-accent"
              onClick={() => {
                void api.unbookmark(item.message.id).then(() => queryClient.invalidateQueries({ queryKey: ["bookmarks"] }));
              }}
            >
              Unsave
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
