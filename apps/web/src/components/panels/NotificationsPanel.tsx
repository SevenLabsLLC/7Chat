import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { channelMessagePath, conversationMessagePath } from "@/lib/message-path";
import {
  disableBrowserAlerts,
  enableBrowserAlerts,
  readBrowserAlertsEnabled,
  readNotificationPermission,
  type BrowserAlertPermission,
} from "@/lib/browser-alerts";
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
      <p className="mt-1 text-sm text-muted">
        Mentions, replies, and friend requests show up here. Muting a conversation stops mention and reply notices for it, and it stops a browser alert for that direct message.
      </p>
      <BrowserAlertControl />
      {preferences.data ? (
        <p className="mt-2 text-xs text-muted">
          Email is not sent. Web push is not implemented, so closing this tab stops browser alerts. Quiet hours are stored only and are not applied.
        </p>
      ) : null}
      {query.isLoading ? <p role="status" className="mt-6 text-sm text-muted">Loading notifications…</p> : null}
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
                else if (item.communityId && item.channelId) {
                  navigate(channelMessagePath(item.communityId, item.channelId, { messageId: item.messageId }));
                } else if (item.conversationId) navigate(conversationMessagePath(item.conversationId, item.messageId));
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

function notificationPermission(): BrowserAlertPermission {
  if (typeof Notification === "undefined") return "unsupported";
  return readNotificationPermission(Notification);
}

function BrowserAlertControl() {
  const [permission, setPermission] = useState<BrowserAlertPermission>(notificationPermission);
  const [enabled, setEnabled] = useState(() => readBrowserAlertsEnabled(typeof localStorage === "undefined" ? undefined : localStorage));
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return;
    let active = true;
    let status: PermissionStatus | undefined;
    const onChange = () => {
      if (!active || !status) return;
      setPermission(readNotificationPermission({ permission: status.state }));
    };
    void navigator.permissions
      .query({ name: "notifications" })
      .then((result) => {
        if (!active) return;
        status = result;
        setPermission(readNotificationPermission({ permission: result.state }));
        result.addEventListener("change", onChange);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      status?.removeEventListener("change", onChange);
    };
  }, []);

  async function turnOn() {
    if (typeof Notification === "undefined" || typeof localStorage === "undefined") {
      setPermission("unsupported");
      return;
    }
    setPending(true);
    try {
      const next = await enableBrowserAlerts({
        permission: notificationPermission(),
        requestPermission: () => Notification.requestPermission(),
        storage: localStorage,
      });
      setPermission(next);
      setEnabled(readBrowserAlertsEnabled(localStorage));
    } finally {
      setPending(false);
    }
  }

  function turnOff() {
    if (typeof localStorage === "undefined") return;
    disableBrowserAlerts(localStorage);
    setEnabled(false);
  }

  const on = enabled && permission === "granted";

  return (
    <div className="mt-4 rounded-md border px-3 py-3">
      <h2 className="text-sm font-medium">Browser alerts</h2>
      <p className="mt-1 text-sm text-muted">
        Mentions and direct messages can alert while this tab is hidden. Replies and friend requests stay in this list.
        A muted conversation stays quiet. Do not disturb on your profile stops these alerts. Quiet hours stay stored and are not applied.
        The alert is shown by this page while the tab is open. Message text stays in that alert.
      </p>
      {permission === "unsupported" ? <p className="mt-2 text-sm text-muted">This browser does not offer notifications.</p> : null}
      {permission === "denied" ? (
        <p className="mt-2 text-sm text-muted">Notifications are blocked for this site. Allow them in the browser settings, then turn alerts on here.</p>
      ) : null}
      {on ? <p className="mt-2 text-sm" role="status">Browser alerts are on for this browser.</p> : null}
      {permission === "granted" && !enabled ? (
        <p className="mt-2 text-sm text-muted">Browser alerts are off in 7Chat. The site permission stays until you change it in the browser.</p>
      ) : null}
      <Button
        className="mt-3"
        type="button"
        variant="secondary"
        size="sm"
        aria-pressed={on}
        disabled={permission === "unsupported" || pending}
        onClick={() => {
          if (on) turnOff();
          else void turnOn();
        }}
      >
        {on ? "Turn off browser alerts" : "Turn on browser alerts"}
      </Button>
    </div>
  );
}
