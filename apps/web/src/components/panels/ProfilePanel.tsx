import type { PresenceStatus } from "@7chat/types";
import { updateProfileSchema } from "@7chat/validation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { ImageFileControl } from "@/components/media/ImageFileControl";
import { statusLabel } from "@/components/people/StatusDot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { mediaUrl } from "@/lib/media";
import { useSession } from "@/stores/session";

const statuses: PresenceStatus[] = ["online", "idle", "dnd", "offline"];

export function ProfilePanel() {
  const user = useSession((state) => state.user);
  const setUser = useSession((state) => state.setUser);
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [status, setStatus] = useState<PresenceStatus>(user?.status ?? "online");
  const [customStatus, setCustomStatus] = useState(user?.customStatus ?? "");
  const [pronouns, setPronouns] = useState(user?.pronouns ?? "");
  const [accentColor, setAccentColor] = useState(user?.accentColor ?? "#c4a35a");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [bannerBroken, setBannerBroken] = useState(false);
  const accentValid = /^#[0-9a-fA-F]{6}$/.test(accentColor);

  useEffect(() => {
    setAvatarBroken(false);
  }, [user?.avatarUrl]);

  useEffect(() => {
    setBannerBroken(false);
  }, [user?.bannerUrl]);

  if (!user) return null;

  const avatarSrc = mediaUrl(user.avatarUrl, 128);
  const bannerSrc = mediaUrl(user.bannerUrl, 960);

  async function saveImage(kind: "avatar" | "banner", file: File) {
    const next = kind === "avatar" ? await api.uploadAvatar(file) : await api.uploadBanner(file);
    setUser(next);
    queryClient.setQueryData(["me"], { user: next });
  }

  async function removeImage(kind: "avatar" | "banner") {
    const next = kind === "avatar" ? await api.deleteAvatar() : await api.deleteBanner();
    setUser(next);
    queryClient.setQueryData(["me"], { user: next });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setSaved(false);
    const parsed = updateProfileSchema.safeParse({
      displayName,
      bio,
      status,
      customStatus: customStatus.trim() ? customStatus.trim() : null,
      pronouns: pronouns.trim() ? pronouns.trim() : null,
      accentColor,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the profile fields.");
      setPending(false);
      return;
    }
    try {
      const next = await api.updateProfile(parsed.data);
      setUser(next);
      queryClient.setQueryData(["me"], { user: next });
      setSaved(true);
    } catch (caught) {
      setError(errorText(caught, "The profile was not saved."));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6">
    <form onSubmit={(event) => void save(event)}>
      <h1 className="text-2xl font-semibold">Profile</h1>
      <p className="mt-1 text-sm text-muted">@{user.username}</p>
      <div className="mt-4 overflow-hidden rounded-md border">
        {bannerSrc && !bannerBroken ? (
          <img src={bannerSrc} alt="" className="h-28 w-full object-cover" onError={() => setBannerBroken(true)} />
        ) : (
          <div className="h-28 w-full bg-surface-2" />
        )}
        <div className="flex items-center gap-3 px-3 py-3">
          {avatarSrc && !avatarBroken ? (
            <img src={avatarSrc} alt="" className="h-12 w-12 rounded-md object-cover" onError={() => setAvatarBroken(true)} />
          ) : (
            <span
              className="flex h-12 w-12 items-center justify-center rounded-md text-sm font-semibold text-white"
              style={{ background: accentValid ? accentColor : "#c4a35a" }}
            >
              {(displayName || user.username).slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-base font-semibold" style={{ color: accentValid ? accentColor : undefined }}>
              {displayName || user.username}
            </p>
            <p className="truncate text-xs text-muted">
              {[pronouns.trim(), customStatus.trim() || statusLabel(status)].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
      </div>
      <label className="mt-4 block text-sm" htmlFor="profile-display-name">
        <span className="text-muted">Display name</span>
        <Input id="profile-display-name" className="mt-1" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required maxLength={64} />
      </label>
      <label className="mt-3 block text-sm" htmlFor="profile-bio">
        <span className="text-muted">Bio</span>
        <textarea
          id="profile-bio"
          value={bio}
          onChange={(event) => setBio(event.target.value)}
          maxLength={280}
          rows={3}
          className="mt-1 w-full rounded-md border bg-surface px-3 py-2 text-base"
        />
      </label>
      <label className="mt-3 block text-sm" htmlFor="profile-status">
        <span className="text-muted">Status</span>
        <select
          id="profile-status"
          value={status}
          onChange={(event) => setStatus(event.target.value as PresenceStatus)}
          className="mt-1 h-11 w-full rounded-md border bg-surface px-3 text-base"
        >
          {statuses.map((item) => (
            <option key={item} value={item}>
              {statusLabel(item)}
            </option>
          ))}
        </select>
      </label>
      <label className="mt-3 block text-sm" htmlFor="profile-custom-status">
        <span className="text-muted">Custom status</span>
        <Input id="profile-custom-status" className="mt-1" value={customStatus} onChange={(event) => setCustomStatus(event.target.value)} maxLength={80} />
      </label>
      <label className="mt-3 block text-sm" htmlFor="profile-pronouns">
        <span className="text-muted">Pronouns</span>
        <Input id="profile-pronouns" className="mt-1" value={pronouns} onChange={(event) => setPronouns(event.target.value)} maxLength={40} />
      </label>
      <div className="mt-3 grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end">
        <label className="block text-sm" htmlFor="profile-accent-picker">
          <span className="text-muted">Accent</span>
          <input
            id="profile-accent-picker"
            className="mt-1 h-11 w-16 cursor-pointer rounded-md border bg-surface px-1"
            type="color"
            value={accentValid ? accentColor : "#c4a35a"}
            onChange={(event) => setAccentColor(event.target.value)}
            aria-label="Accent color"
          />
        </label>
        <label className="block text-sm" htmlFor="profile-accent">
          <span className="text-muted">Accent hex</span>
          <Input id="profile-accent" className="mt-1" value={accentColor} onChange={(event) => setAccentColor(event.target.value)} maxLength={7} spellCheck={false} />
        </label>
      </div>
      <ImageFileControl
        label="Avatar"
        url={user.avatarUrl}
        size={128}
        frameClassName="h-16 w-16 rounded-md"
        preview={false}
        onFile={(file) => saveImage("avatar", file)}
        onRemove={() => removeImage("avatar")}
      />
      <ImageFileControl
        label="Banner"
        url={user.bannerUrl}
        size={960}
        frameClassName="h-24 w-full rounded-md"
        preview={false}
        onFile={(file) => saveImage("banner", file)}
        onRemove={() => removeImage("banner")}
      />
      {error ? <p role="alert" className="mt-3 text-sm text-danger">{error}</p> : null}
      {saved ? <p className="mt-3 text-sm text-accent">Saved.</p> : null}
      <Button className="mt-4" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save profile"}
      </Button>
    </form>
    <AccountRecords />
    </div>
  );
}

function AccountRecords() {
  const warnings = useQuery({ queryKey: ["my-warnings"], queryFn: () => api.myWarnings() });
  const bans = useQuery({ queryKey: ["my-bans"], queryFn: () => api.myBans() });
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="mt-8 space-y-6">
      <section>
        <h2 className="text-lg font-semibold">Warnings</h2>
        {warnings.isLoading ? <p role="status" className="mt-2 text-sm text-muted">Loading warnings…</p> : null}
        {warnings.isError ? (
          <p role="alert" className="mt-2 text-sm text-danger">
            {errorText(warnings.error, "Warnings could not be loaded.")}{" "}
            <button type="button" className="underline" onClick={() => void warnings.refetch()}>
              Retry
            </button>
          </p>
        ) : null}
        {warnings.data?.warnings.length === 0 ? <p className="mt-2 text-sm text-muted">No warnings.</p> : null}
        <ul className="mt-2 space-y-2">
          {warnings.data?.warnings.map((warning) => (
            <li key={warning.id} className="rounded-md border px-3 py-2 text-sm">
              <p className="font-medium">{warning.communityName}</p>
              <p>{warning.reason}</p>
              <p className="text-xs text-muted">From {warning.actorUsername}</p>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-lg font-semibold">Bans</h2>
        {bans.isLoading ? <p role="status" className="mt-2 text-sm text-muted">Loading bans…</p> : null}
        {bans.isError ? (
          <p role="alert" className="mt-2 text-sm text-danger">
            {errorText(bans.error, "Bans could not be loaded.")}{" "}
            <button type="button" className="underline" onClick={() => void bans.refetch()}>
              Retry
            </button>
          </p>
        ) : null}
        {bans.data?.bans.length === 0 ? <p className="mt-2 text-sm text-muted">No active bans.</p> : null}
        <ul className="mt-2 space-y-3">
          {bans.data?.bans.map((ban) => (
            <li key={ban.id} className="rounded-md border px-3 py-2 text-sm">
              <p className="font-medium">{ban.communityName}</p>
              <p>{ban.reason}</p>
              {ban.appeal ? <p className="mt-1 text-xs text-muted">Appeal {ban.appeal.status}</p> : null}
              {!ban.appeal ? <BanAppeal communityId={ban.communityId} onError={setError} /> : null}
            </li>
          ))}
        </ul>
        {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
      </section>
    </div>
  );
}

function BanAppeal({ communityId, onError }: { communityId: string; onError: (message: string | null) => void }) {
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");

  return (
    <form
      className="mt-2 space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        onError(null);
        void api
          .submitAppeal(communityId, { body })
          .then(() => {
            setBody("");
            return queryClient.invalidateQueries({ queryKey: ["my-bans"] });
          })
          .catch((caught: unknown) => onError(errorText(caught, "The appeal was not submitted.")));
      }}
    >
      <textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        maxLength={1000}
        rows={3}
        aria-label="Appeal"
        placeholder="Why should this ban be lifted?"
        className="w-full rounded-md border bg-surface px-3 py-2 text-base"
      />
      <Button type="submit" size="sm" disabled={body.trim().length === 0}>
        Submit appeal
      </Button>
    </form>
  );
}
