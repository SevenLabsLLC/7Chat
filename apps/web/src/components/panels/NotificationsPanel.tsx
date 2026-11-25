import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";

export function NotificationsPanel() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["notifications"], queryFn: () => api.notifications() });
  const preferences = useQuery({ queryKey: ["notification-preferences"], queryFn: () => api.notificationPreferences() });

  return (
    <section className="min-h-0 flex-1 overflow-y-auto px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Notifications</h1>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => {
            void api.markAllNotificationsRead().then(() => queryClient.invalidateQueries({ queryKey: ["notifications"] }));
          }}
        >
          Mark all read
        </Button>
      </div>
      <p className="mt-1 text-sm text-muted">Mentions, replies, and friend requests show up here. Muting a channel stops mention and reply notices for it.</p>
      {preferences.data ? (
        <p className="mt-2 text-xs text-muted">
          Email is not sent. Browser push is not implemented. Quiet hours are stored only and are not applied.
        </p>
      ) : null}
      {query.isLoading ? <p className="mt-6 text-sm text-muted">Loading notifications…</p> : null}
      {query.isError ? (
        <div className="mt-6">
          <p className="text-sm text-danger">{errorText(query.error, "Notifications could not be loaded.")}</p>
          <Button className="mt-3" type="button" variant="secondary" size="sm" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : null}
      {query.data && query.data.notifications.length === 0 ? <p className="mt-6 text-sm text-muted">No notifications.</p> : null}
      <ul className="mt-4 space-y-2">
        {query.data?.notifications.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => {
                void api.markNotificationRead(item.id).then(() => queryClient.invalidateQueries({ queryKey: ["notifications"] }));
                if (item.kind === "friend_request") navigate("/");
                else if (item.communityId && item.channelId) navigate(`/c/${item.communityId}/channels/${item.channelId}`);
                else if (item.conversationId) navigate(`/dm/${item.conversationId}`);
              }}
              className={`w-full rounded-md border px-3 py-2 text-left ${item.read ? "opacity-70" : "border-accent/50"}`}
            >
              <p className="text-sm font-medium">{item.title}</p>
              <p className="mt-1 text-sm text-muted">{item.body}</p>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
