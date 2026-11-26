import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Mark } from "@/components/brand/Mark";
import { Dialog, Field, FormError } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { mediaUrl } from "@/lib/media";
import { useRealtime } from "@/lib/realtime";
import { useSession } from "@/stores/session";

export function CommunityRail() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setNavOpen = useSession((state) => state.setNavOpen);
  const { communityId } = useParams();
  const [open, setOpen] = useState(false);
  const { socket } = useRealtime();
  const communities = useQuery({ queryKey: ["communities"], queryFn: () => api.communities() });
  const communityIds = communities.data?.communities.map((community) => community.id).join(" ") ?? "";

  useEffect(() => {
    if (!socket || communityIds.length === 0) return;
    for (const id of communityIds.split(" ")) {
      socket.emit("community:join", { communityId: id });
    }
  }, [socket, communityIds]);

  function go(path: string) {
    setNavOpen(false);
    navigate(path);
  }

  return (
    <nav aria-label="Communities" className="flex h-full w-[4.5rem] flex-col items-center gap-3 bg-surface py-4">
      <button type="button" aria-label="Home" onClick={() => go("/")} className="flex h-11 w-11 items-center justify-center text-accent">
        <Mark className="h-9 w-9" />
      </button>
      <div className="flex w-full flex-1 flex-col items-center gap-2 overflow-y-auto px-2">
        {communities.isLoading ? <p className="px-1 text-center text-[10px] text-muted">…</p> : null}
        {communities.isError ? (
          <button type="button" className="px-1 text-center text-[10px] text-danger" onClick={() => void communities.refetch()}>
            Retry
          </button>
        ) : null}
        {communities.data?.communities.map((community) => {
          const active = community.id === communityId;
          return (
            <button
              key={community.id}
              type="button"
              title={community.name}
              aria-current={active ? "page" : undefined}
              onClick={() => go(`/c/${community.id}`)}
              className={`flex h-11 w-11 items-center justify-center overflow-hidden rounded-md border text-xs font-semibold ${
                active ? "border-accent bg-surface-2 text-accent" : "border-transparent bg-surface-2 text-foreground"
              }`}
            >
              {community.iconUrl ? (
                <img src={mediaUrl(community.iconUrl, 64)} alt="" className="h-full w-full object-cover" />
              ) : (
                community.name.slice(0, 2).toUpperCase()
              )}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-label="Create community"
        onClick={() => setOpen(true)}
        className="flex h-11 w-11 items-center justify-center rounded-md border border-dashed text-muted hover:text-foreground"
      >
        <Plus className="h-5 w-5" />
      </button>
      {open ? <CreateCommunity onClose={() => setOpen(false)} onCreated={(id) => { setOpen(false); void queryClient.invalidateQueries({ queryKey: ["communities"] }); go(`/c/${id}`); }} /> : null}
    </nav>
  );
}

function CreateCommunity({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [icon, setIcon] = useState<File | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (createdId) {
      onCreated(createdId);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const detail = await api.createCommunity({
        name,
        description,
        visibility,
      });
      if (icon) {
        try {
          await api.uploadCommunityIcon(detail.community.id, icon);
        } catch (caught) {
          setCreatedId(detail.community.id);
          setError(errorText(caught, "The community was created, but the icon was not saved."));
          setPending(false);
          return;
        }
      }
      onCreated(detail.community.id);
    } catch (caught) {
      setError(errorText(caught, "The community was not created."));
      setPending(false);
    }
  }

  return (
    <Dialog title="New community" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)}>
        <Field label="Name">
          <Input value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} />
        </Field>
        <Field label="Description">
          <Input value={description} onChange={(event) => setDescription(event.target.value)} maxLength={400} />
        </Field>
        <Field label="Visibility">
          <select
            value={visibility}
            onChange={(event) => setVisibility(event.target.value === "private" ? "private" : "public")}
            className="h-10 w-full rounded-md border bg-surface px-3 text-sm"
          >
            <option value="public">Public — listed for discovery</option>
            <option value="private">Private — invite only</option>
          </select>
        </Field>
        <Field label="Icon">
          <input
            className="block w-full text-sm"
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            aria-label="Community icon"
            onChange={(event) => setIcon(event.target.files?.[0] ?? null)}
          />
        </Field>
        <p className="mt-2 text-xs text-muted">PNG, JPEG, GIF, or WebP. Leave this blank to create the community without an icon.</p>
        <FormError message={error} />
        {createdId ? (
          <Button className="mt-4" type="button" onClick={() => onCreated(createdId)}>
            Open community
          </Button>
        ) : (
          <Button className="mt-4" type="submit" disabled={pending || name.trim().length === 0}>
            {pending ? "Creating…" : "Create community"}
          </Button>
        )}
      </form>
    </Dialog>
  );
}
