import type { AppealView, AuditEventView, ChannelSummary, KeywordView } from "@7chat/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";

export function ModerationPanel({ communityId }: { communityId: string }) {
  const detail = useQuery({ queryKey: ["community", communityId], queryFn: () => api.community(communityId) });
  const allowed = detail.data?.permissions.includes("ModerateMembers") ?? false;

  if (detail.isLoading) return <p role="status" className="px-4 py-6 text-sm text-muted">Loading moderation…</p>;
  if (detail.isError) {
    return (
      <div className="px-4 py-6">
        <p role="alert" className="text-sm text-danger">{errorText(detail.error, "Moderation could not be loaded.")}</p>
        <Button className="mt-3" type="button" variant="secondary" size="sm" onClick={() => void detail.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!allowed) return <p className="px-4 py-6 text-sm text-muted">You cannot moderate this community.</p>;

  const textChannels = detail.data?.channels.filter((channel) => channel.type === "text") ?? [];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-6">
      <div>
        <h1 className="text-2xl font-semibold">Moderation</h1>
        <p className="mt-1 text-sm text-muted">
          Warnings, timeouts, kicks, and bans are on each person in the member list. Keyword matching is a list, not a
          machine-learning moderator.
        </p>
      </div>
      <KeywordEditor communityId={communityId} />
      <SlowModeEditor communityId={communityId} channels={textChannels} />
      <AppealQueue communityId={communityId} />
    </div>
  );
}

export function AuditPanel({ communityId }: { communityId: string }) {
  const detail = useQuery({ queryKey: ["community", communityId], queryFn: () => api.community(communityId) });
  const allowed = detail.data?.permissions.includes("ViewAuditLog") ?? false;
  const audit = useQuery({
    queryKey: ["audit", communityId],
    queryFn: () => api.communityAudit(communityId),
    enabled: allowed,
  });

  if (detail.isLoading) return <p role="status" className="px-4 py-6 text-sm text-muted">Loading the audit log…</p>;
  if (detail.isError) {
    return (
      <div className="px-4 py-6">
        <p role="alert" className="text-sm text-danger">{errorText(detail.error, "The audit log could not be loaded.")}</p>
        <Button className="mt-3" type="button" variant="secondary" size="sm" onClick={() => void detail.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!allowed) return <p className="px-4 py-6 text-sm text-muted">You cannot read this audit log.</p>;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <h1 className="text-2xl font-semibold">Audit log</h1>
      <p className="mt-1 text-sm text-muted">The latest 100 moderation events in this community.</p>
      {audit.isLoading ? <p className="mt-4 text-sm text-muted">Loading events…</p> : null}
      {audit.isError ? <p className="mt-4 text-sm text-danger">{errorText(audit.error)}</p> : null}
      <EventList events={audit.data?.events ?? []} />
    </div>
  );
}

function KeywordEditor({ communityId }: { communityId: string }) {
  const queryClient = useQueryClient();
  const keywords = useQuery({ queryKey: ["keywords", communityId], queryFn: () => api.keywords(communityId) });
  const [phrase, setPhrase] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function add(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api.addKeyword(communityId, { phrase });
      setPhrase("");
      await queryClient.invalidateQueries({ queryKey: ["keywords", communityId] });
    } catch (caught) {
      setError(errorText(caught, "The keyword was not added."));
    }
  }

  return (
    <section>
      <h2 className="text-lg font-semibold">Keyword list</h2>
      <p className="mt-1 text-sm text-muted">A matching message is refused and the attempt is written to the audit log.</p>
      <form onSubmit={(event) => void add(event)} className="mt-3 flex gap-2">
        <Input value={phrase} onChange={(event) => setPhrase(event.target.value)} aria-label="Keyword" placeholder="phrase" minLength={2} maxLength={40} />
        <Button type="submit" disabled={phrase.trim().length < 2}>
          Add
        </Button>
      </form>
      {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
      {keywords.isError ? <p className="mt-2 text-sm text-danger">{errorText(keywords.error)}</p> : null}
      <ul className="mt-3 space-y-2">
        {keywords.data?.keywords.map((keyword) => (
          <KeywordRow key={keyword.id} communityId={communityId} keyword={keyword} />
        ))}
      </ul>
      {keywords.data?.keywords.length === 0 ? <p className="mt-2 text-sm text-muted">No keywords yet.</p> : null}
    </section>
  );
}

function KeywordRow({ communityId, keyword }: { communityId: string; keyword: KeywordView }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  return (
    <li className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
      <span>{keyword.phrase}</span>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        onClick={() => {
          setError(null);
          void api
            .removeKeyword(communityId, keyword.id)
            .then(() => queryClient.invalidateQueries({ queryKey: ["keywords", communityId] }))
            .catch((caught: unknown) => setError(errorText(caught, "The keyword was not removed.")));
        }}
      >
        Remove
      </Button>
      {error ? <span className="text-xs text-danger">{error}</span> : null}
    </li>
  );
}

function SlowModeEditor({ communityId, channels }: { communityId: string; channels: ChannelSummary[] }) {
  return (
    <section>
      <h2 className="text-lg font-semibold">Slow mode</h2>
      <p className="mt-1 text-sm text-muted">Seconds each person must wait between messages in a text channel. Zero turns it off.</p>
      <ul className="mt-3 space-y-3">
        {channels.map((channel) => (
          <SlowModeRow key={channel.id} communityId={communityId} channel={channel} />
        ))}
      </ul>
      {channels.length === 0 ? <p className="mt-2 text-sm text-muted">No text channels.</p> : null}
    </section>
  );
}

function SlowModeRow({ communityId, channel }: { communityId: string; channel: ChannelSummary }) {
  const queryClient = useQueryClient();
  const [seconds, setSeconds] = useState(String(channel.slowModeSeconds));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    const value = Number(seconds);
    if (!Number.isInteger(value) || value < 0 || value > 21600) {
      setError("Enter a whole number from 0 to 21600.");
      return;
    }
    try {
      await api.setSlowMode(communityId, channel.id, { seconds: value });
      setSaved(true);
      await queryClient.invalidateQueries({ queryKey: ["community", communityId] });
    } catch (caught) {
      setError(errorText(caught, "Slow mode was not saved."));
    }
  }

  return (
    <li>
      <form onSubmit={(event) => void save(event)} className="flex flex-wrap items-center gap-2">
        <span className="min-w-24 text-sm font-medium">#{channel.name}</span>
        <Input
          className="w-28"
          type="number"
          min={0}
          max={21600}
          value={seconds}
          aria-label={`Slow mode for ${channel.name}`}
          onChange={(event) => setSeconds(event.target.value)}
        />
        <Button type="submit" size="sm" variant="secondary">
          Save
        </Button>
        {saved ? <span className="text-xs text-accent">Saved.</span> : null}
        {error ? <span className="text-xs text-danger">{error}</span> : null}
      </form>
    </li>
  );
}

function AppealQueue({ communityId }: { communityId: string }) {
  const appeals = useQuery({ queryKey: ["appeals", communityId], queryFn: () => api.appeals(communityId) });
  return (
    <section>
      <h2 className="text-lg font-semibold">Ban appeals</h2>
      {appeals.isLoading ? <p className="mt-2 text-sm text-muted">Loading appeals…</p> : null}
      {appeals.isError ? <p className="mt-2 text-sm text-danger">{errorText(appeals.error)}</p> : null}
      {appeals.data?.appeals.length === 0 ? <p className="mt-2 text-sm text-muted">No appeals.</p> : null}
      <ul className="mt-3 space-y-3">
        {appeals.data?.appeals.map((appeal) => (
          <AppealRow key={appeal.id} communityId={communityId} appeal={appeal} />
        ))}
      </ul>
    </section>
  );
}

function AppealRow({ communityId, appeal }: { communityId: string; appeal: AppealView }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  async function decide(kind: "accept" | "deny") {
    setError(null);
    try {
      if (kind === "accept") await api.acceptAppeal(communityId, appeal.id);
      else await api.denyAppeal(communityId, appeal.id);
      await queryClient.invalidateQueries({ queryKey: ["appeals", communityId] });
    } catch (caught) {
      setError(errorText(caught, "The appeal was not updated."));
    }
  }

  return (
    <li className="rounded-md border px-3 py-2 text-sm">
      <p className="font-medium">@{appeal.username}</p>
      <p className="mt-1">{appeal.body}</p>
      <p className="mt-1 text-xs text-muted">{appeal.status}</p>
      {appeal.status === "open" ? (
        <div className="mt-2 flex gap-2">
          <Button type="button" size="sm" onClick={() => void decide("accept")}>
            Accept and unban
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => void decide("deny")}>
            Deny
          </Button>
        </div>
      ) : null}
      {error ? <p className="mt-2 text-xs text-danger">{error}</p> : null}
    </li>
  );
}

export function EventList({ events }: { events: AuditEventView[] }) {
  if (events.length === 0) return <p className="mt-4 text-sm text-muted">No audit events yet.</p>;
  return (
    <ul className="mt-4 space-y-2">
      {events.map((event) => (
        <li key={event.id} className="rounded-md border px-3 py-2 text-sm">
          <p className="font-medium">{event.action}</p>
          <p className="text-muted">{event.summary}</p>
          <p className="text-xs text-muted">
            {event.actorUsername}
            {event.communityName ? ` · ${event.communityName}` : ""} · {new Date(event.createdAt).toLocaleString()}
          </p>
        </li>
      ))}
    </ul>
  );
}
