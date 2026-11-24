import type { PresenceStatus } from "@7chat/types";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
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
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? "");
  const [bannerUrl, setBannerUrl] = useState(user?.bannerUrl ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  if (!user) return null;

  async function save(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      const next = await api.updateProfile({
        displayName,
        bio,
        status,
        customStatus: customStatus.trim() ? customStatus.trim() : null,
        pronouns: pronouns.trim() ? pronouns.trim() : null,
        accentColor,
        avatarUrl: avatarUrl.trim() ? avatarUrl.trim() : null,
        bannerUrl: bannerUrl.trim() ? bannerUrl.trim() : null,
      });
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
    <form onSubmit={(event) => void save(event)} className="mx-auto w-full max-w-xl px-4 py-6">
      <h1 className="text-2xl font-semibold">Profile</h1>
      <p className="mt-1 text-sm text-muted">@{user.username}</p>
      {bannerUrl ? <img src={bannerUrl} alt="" className="mt-4 h-28 w-full rounded-md object-cover" /> : null}
      <label className="mt-4 block text-sm">
        <span className="text-muted">Display name</span>
        <Input className="mt-1" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required maxLength={64} />
      </label>
      <label className="mt-3 block text-sm">
        <span className="text-muted">Bio</span>
        <textarea
          value={bio}
          onChange={(event) => setBio(event.target.value)}
          maxLength={280}
          rows={3}
          className="mt-1 w-full rounded-md border bg-surface px-3 py-2 text-sm"
        />
      </label>
      <label className="mt-3 block text-sm">
        <span className="text-muted">Status</span>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value as PresenceStatus)}
          className="mt-1 h-10 w-full rounded-md border bg-surface px-3 text-sm"
        >
          {statuses.map((item) => (
            <option key={item} value={item}>
              {item === "dnd" ? "Do not disturb" : item}
            </option>
          ))}
        </select>
      </label>
      <label className="mt-3 block text-sm">
        <span className="text-muted">Custom status</span>
        <Input className="mt-1" value={customStatus} onChange={(event) => setCustomStatus(event.target.value)} maxLength={80} />
      </label>
      <label className="mt-3 block text-sm">
        <span className="text-muted">Pronouns</span>
        <Input className="mt-1" value={pronouns} onChange={(event) => setPronouns(event.target.value)} maxLength={40} />
      </label>
      <label className="mt-3 block text-sm">
        <span className="text-muted">Accent color</span>
        <Input className="mt-1" type="color" value={accentColor} onChange={(event) => setAccentColor(event.target.value)} />
      </label>
      <label className="mt-3 block text-sm">
        <span className="text-muted">Avatar URL</span>
        <Input className="mt-1" value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} placeholder="https://" />
      </label>
      <label className="mt-3 block text-sm">
        <span className="text-muted">Banner URL</span>
        <Input className="mt-1" value={bannerUrl} onChange={(event) => setBannerUrl(event.target.value)} placeholder="https://" />
      </label>
      <p className="mt-2 text-xs text-muted">
        Avatar and banner are image URLs. Object storage upload is not implemented, so there is no file picker.
      </p>
      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      {saved ? <p className="mt-3 text-sm text-accent">Saved.</p> : null}
      <Button className="mt-4" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save profile"}
      </Button>
    </form>
  );
}
