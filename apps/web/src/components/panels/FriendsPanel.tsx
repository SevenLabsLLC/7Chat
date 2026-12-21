import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { StatusDot, statusLabel } from "@/components/people/StatusDot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { useLivePresence } from "@/stores/presence";

export function FriendsPanel() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const live = useLivePresence((state) => state.byUser);
  const friends = useQuery({ queryKey: ["friends"], queryFn: () => api.friends() });
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [mutualFor, setMutualFor] = useState<string | null>(null);
  const mutual = useQuery({
    queryKey: ["mutual", mutualFor],
    queryFn: () => api.mutualFriends(mutualFor ?? ""),
    enabled: Boolean(mutualFor),
  });

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["friends"] });
  }

  async function sendRequest(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.requestFriend(username);
      setNotice(result.status === "accepted" ? "You are now friends." : "Friend request sent.");
      setUsername("");
      await refresh();
    } catch (caught) {
      setError(errorText(caught, "The request was not sent."));
    } finally {
      setPending(false);
    }
  }

  async function message(usernameToOpen: string) {
    setError(null);
    try {
      const conversation = await api.openConversation({ kind: "dm", username: usernameToOpen });
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      navigate(`/dm/${conversation.id}`);
    } catch (caught) {
      setError(errorText(caught, "Could not open that conversation."));
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <div>
        <h1 className="text-2xl font-semibold">Friends</h1>
        <p className="mt-1 text-sm text-muted">Requests, blocks, and people you can message.</p>
      </div>
      <form onSubmit={(event) => void sendRequest(event)} className="flex flex-col gap-2 sm:flex-row">
        <Input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Username" aria-label="Username" />
        <Button type="submit" disabled={pending || username.trim().length === 0}>
          {pending ? "Sending…" : "Add friend"}
        </Button>
      </form>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {notice ? <p className="text-sm text-accent">{notice}</p> : null}

      {friends.isLoading ? <p className="text-sm text-muted">Loading friends…</p> : null}
      {friends.isError ? (
        <p className="text-sm text-danger">
          {errorText(friends.error, "Friends could not be loaded.")}{" "}
          <button type="button" className="underline" onClick={() => void friends.refetch()}>
            Retry
          </button>
        </p>
      ) : null}

      {friends.data ? (
        <>
          <Section title="Incoming">
            {friends.data.incoming.length === 0 ? <Empty text="No incoming requests." /> : null}
            {friends.data.incoming.map((request) => (
              <Row
                key={request.id}
                name={request.user.displayName}
                detail={`@${request.user.username}`}
                status={live[request.user.id] ?? request.user.status}
                accent={request.user.accentColor}
                actions={
                  <>
                    <Button type="button" size="sm" onClick={() => void api.acceptFriend(request.id).then(refresh).catch((caught: unknown) => setError(errorText(caught)))}>
                      Accept
                    </Button>
                    <Button type="button" size="sm" variant="secondary" onClick={() => void api.declineFriend(request.id).then(refresh).catch((caught: unknown) => setError(errorText(caught)))}>
                      Decline
                    </Button>
                  </>
                }
              />
            ))}
          </Section>
          <Section title="Outgoing">
            {friends.data.outgoing.length === 0 ? <Empty text="No outgoing requests." /> : null}
            {friends.data.outgoing.map((request) => (
              <Row
                key={request.id}
                name={request.user.displayName}
                detail={`@${request.user.username}`}
                status={live[request.user.id] ?? request.user.status}
                accent={request.user.accentColor}
                actions={
                  <Button type="button" size="sm" variant="secondary" onClick={() => void api.cancelFriend(request.id).then(refresh).catch((caught: unknown) => setError(errorText(caught)))}>
                    Cancel
                  </Button>
                }
              />
            ))}
          </Section>
          <Section title="Friends">
            {friends.data.friends.length === 0 ? <Empty text="No friends yet." /> : null}
            {friends.data.friends.map((person) => (
              <Row
                key={person.id}
                name={person.displayName}
                detail={`@${person.username} · ${person.customStatus || statusLabel(live[person.id] ?? person.status)}`}
                status={live[person.id] ?? person.status}
                accent={person.accentColor}
                actions={
                  <>
                    <Button type="button" size="sm" variant="secondary" onClick={() => navigate(`/u/${person.username}`)}>
                      Profile
                    </Button>
                    <Button type="button" size="sm" onClick={() => void message(person.username)}>
                      Message
                    </Button>
                    <Button type="button" size="sm" variant="secondary" onClick={() => setMutualFor(person.username)}>
                      Mutual
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => void api.removeFriend(person.id).then(refresh).catch((caught: unknown) => setError(errorText(caught)))}>
                      Remove
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => void api.blockUser(person.username).then(refresh).catch((caught: unknown) => setError(errorText(caught)))}>
                      Block
                    </Button>
                  </>
                }
              />
            ))}
          </Section>
          {mutualFor ? (
            <Section title={`Mutual with @${mutualFor}`}>
              {mutual.isLoading ? <p className="text-sm text-muted">Loading mutual friends…</p> : null}
              {mutual.isError ? <p className="text-sm text-danger">{errorText(mutual.error)}</p> : null}
              {mutual.data?.users.length === 0 ? <Empty text="No mutual friends." /> : null}
              {mutual.data?.users.map((person) => (
                <p key={person.id} className="text-sm">
                  {person.displayName} <span className="text-muted">@{person.username}</span>
                </p>
              ))}
            </Section>
          ) : null}
          <Section title="Blocked">
            {friends.data.blocked.length === 0 ? <Empty text="You have not blocked anyone." /> : null}
            {friends.data.blocked.map((person) => (
              <Row
                key={person.id}
                name={person.displayName}
                detail={`@${person.username}`}
                status="offline"
                accent={person.accentColor}
                actions={
                  <Button type="button" size="sm" variant="secondary" onClick={() => void api.unblockUser(person.id).then(refresh).catch((caught: unknown) => setError(errorText(caught)))}>
                    Unblock
                  </Button>
                }
              />
            ))}
          </Section>
        </>
      ) : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-medium uppercase tracking-[0.14em] text-muted">{title}</h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="text-sm text-muted">{text}</p>;
}

function Row({
  name,
  detail,
  status,
  accent,
  actions,
}: {
  name: string;
  detail: string;
  status: "online" | "idle" | "dnd" | "offline";
  accent: string;
  actions: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-md border bg-surface px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="flex items-center gap-2 font-medium" style={{ color: accent }}>
          <StatusDot status={status} />
          {name}
        </p>
        <p className="text-xs text-muted">{detail}</p>
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}
