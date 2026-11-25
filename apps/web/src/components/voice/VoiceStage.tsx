import type { VoiceParticipantView } from "@7chat/types";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { CallMedia, useVoice, type VoiceTarget } from "@/lib/voice";

export function VoiceStage({
  channelId,
  title,
  subtitle,
}: {
  channelId: string;
  title: string;
  subtitle?: string;
}) {
  const voice = useVoice();
  const roster = useQuery({
    queryKey: ["voice", "channel", channelId],
    queryFn: () => api.voiceRoster(channelId),
    refetchInterval: 15_000,
  });
  const target: VoiceTarget = { kind: "channel", channelId, title };
  const here = isCurrent(voice.target, target);
  const inRoom = here && (voice.status === "connected" || voice.status === "reconnecting" || voice.status === "connecting");

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4">
      <header>
        <h1 className="text-base font-semibold">{title}</h1>
        <p className="text-xs text-muted">{subtitle || "Voice channel"}</p>
      </header>
      <div className="mt-4">
        {roster.isLoading ? <p className="text-sm text-muted">Loading who has joined…</p> : null}
        {roster.isError ? (
          <p className="text-sm text-danger">{errorText(roster.error, "The voice roster could not be loaded.")}</p>
        ) : null}
        {roster.data && roster.data.participants.length === 0 && !inRoom ? (
          <p className="text-sm text-muted">No one is in this voice channel.</p>
        ) : null}
        {!inRoom && roster.data && roster.data.participants.length > 0 ? (
          <JoinedList people={roster.data.participants} />
        ) : null}
        {inRoom ? (
          <CallMedia empty="You are the only person connected to this room." />
        ) : (
          <div className="mt-4">
            <Button type="button" disabled={voice.status === "connecting" && here} onClick={() => void voice.join(target)}>
              {voice.status === "connecting" && here ? "Joining…" : here && voice.status === "disconnected" ? "Try again" : "Join voice"}
            </Button>
            {here && voice.lastError ? <p className="mt-2 text-sm text-danger">{voice.lastError}</p> : null}
          </div>
        )}
      </div>
    </section>
  );
}

export function CallJoin({
  conversationId,
  kind,
  title,
}: {
  conversationId: string;
  kind: "dm" | "group";
  title: string;
}) {
  const voice = useVoice();
  const roster = useQuery({
    queryKey: ["voice", "call", conversationId],
    queryFn: () => api.callRoster(conversationId),
    refetchInterval: 15_000,
  });
  const target: VoiceTarget = { kind, conversationId, title };
  const here = isCurrent(voice.target, target);
  const inRoom = here && (voice.status === "connected" || voice.status === "reconnecting" || voice.status === "connecting");
  const others = roster.data?.participants.length ?? 0;

  return (
    <div className="border-b px-4 py-3">
      {roster.isError ? <p className="mb-2 text-sm text-danger">{errorText(roster.error, "The call roster could not be loaded.")}</p> : null}
      {inRoom ? (
        <CallMedia empty="You are the only person in this call." />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted">
            {others === 0 ? "No one is in a call." : `${others} joined this call.`}
          </p>
          <Button type="button" size="sm" disabled={voice.status === "connecting" && here} onClick={() => void voice.join(target)}>
            {voice.status === "connecting" && here ? "Calling…" : others > 0 ? "Join call" : "Start call"}
          </Button>
          {here && voice.lastError ? <p className="text-sm text-danger">{voice.lastError}</p> : null}
        </div>
      )}
    </div>
  );
}

function JoinedList({ people }: { people: VoiceParticipantView[] }) {
  return (
    <>
      <ul className="mt-3 space-y-2">
        {people.map((person) => (
          <li key={person.userId} className="text-sm">
            <span className="font-medium">{person.displayName}</span>
            <span className="text-muted">
              {" "}
              joined
              {person.microphone ? "" : " · mic off"}
              {person.deafened ? " · deafened" : ""}
              {person.camera ? " · camera" : ""}
              {person.screen ? " · sharing" : ""}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">Speaking and video show after this client connects to the room.</p>
    </>
  );
}

function isCurrent(current: VoiceTarget | null, next: VoiceTarget): boolean {
  if (!current) return false;
  if (next.kind === "channel") return current.kind === "channel" && current.channelId === next.channelId;
  return current.kind !== "channel" && current.conversationId === next.conversationId;
}
