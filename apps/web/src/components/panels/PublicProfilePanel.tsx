import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { StatusDot, statusLabel } from "@/components/people/StatusDot";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { mediaUrl } from "@/lib/media";
import { useLivePresence } from "@/stores/presence";
import { useSession } from "@/stores/session";

export function PublicProfilePanel() {
  const { username } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useSession((state) => state.user);
  const live = useLivePresence((state) => state.byUser);
  const profile = useQuery({
    queryKey: ["profile", username],
    queryFn: () => api.profile(username ?? ""),
    enabled: Boolean(username),
  });

  if (!username) return <p className="px-4 py-6 text-sm text-muted">Choose a profile.</p>;
  if (profile.isLoading) return <p role="status" className="px-4 py-6 text-sm text-muted">Loading profile…</p>;
  if (profile.isError || !profile.data) {
    return (
      <div className="px-4 py-6">
        <p className="text-sm text-danger">{errorText(profile.error, "That profile could not be loaded.")}</p>
        <Button className="mt-3" type="button" variant="secondary" size="sm" onClick={() => void profile.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const person = profile.data;
  const status = live[person.id] ?? person.status;
  const avatarSrc = mediaUrl(person.avatarUrl, 128);
  const bannerSrc = mediaUrl(person.bannerUrl, 960);
  const mine = me?.id === person.id;

  return (
    <section className="mx-auto w-full max-w-xl px-4 py-6">
      <div className="overflow-hidden rounded-md border">
        {bannerSrc ? <img src={bannerSrc} alt="" className="h-28 w-full object-cover" /> : <div className="h-28 w-full bg-surface-2" />}
        <div className="flex items-center gap-3 px-3 py-3">
          {avatarSrc ? (
            <img src={avatarSrc} alt="" className="h-12 w-12 rounded-md object-cover" />
          ) : (
            <span
              className="flex h-12 w-12 items-center justify-center rounded-md text-sm font-semibold text-white"
              style={{ background: person.accentColor }}
            >
              {person.displayName.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold" style={{ color: person.accentColor }}>
              {person.displayName}
            </h1>
            <p className="truncate text-xs text-muted">@{person.username}</p>
            <p className="mt-1 flex items-center gap-1 text-xs text-muted">
              <StatusDot status={status} />
              {[person.pronouns, person.customStatus || statusLabel(status)].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
      </div>
      {person.bio ? <p className="mt-4 whitespace-pre-wrap text-sm">{person.bio}</p> : <p className="mt-4 text-sm text-muted">No bio yet.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {mine ? (
          <Button type="button" onClick={() => navigate("/profile")}>
            Edit profile
          </Button>
        ) : person.bot ? null : (
          <Button
            type="button"
            onClick={() => {
              void api.openConversation({ kind: "dm", username: person.username }).then((conversation) => {
                void queryClient.invalidateQueries({ queryKey: ["conversations"] });
                navigate(`/dm/${conversation.id}`);
              });
            }}
          >
            Message
          </Button>
        )}
      </div>
    </section>
  );
}
