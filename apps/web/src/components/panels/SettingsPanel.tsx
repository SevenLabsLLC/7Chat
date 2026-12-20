import type { PermissionName } from "@7chat/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { CommunityBotsSection, CommunityWebhooksSection } from "@/components/developers/DeveloperPanels";
import { ImageFileControl } from "@/components/media/ImageFileControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { useSession } from "@/stores/session";

const BITS: PermissionName[] = [
  "ViewCommunity",
  "ViewChannel",
  "SendMessages",
  "CreateInvite",
  "ManageChannels",
  "ManageRoles",
  "ManageCommunity",
  "ModerateMembers",
  "ViewAuditLog",
  "Administrator",
];

export function SettingsPanel({ communityId }: { communityId: string }) {
  const user = useSession((state) => state.user);
  const detail = useQuery({ queryKey: ["community", communityId], queryFn: () => api.community(communityId) });
  const roles = useQuery({ queryKey: ["roles", communityId], queryFn: () => api.roles(communityId) });
  const permissions = new Set(detail.data?.permissions ?? []);
  const invites = useQuery({
    queryKey: ["invites", communityId],
    queryFn: () => api.invites(communityId),
    enabled: permissions.has("CreateInvite"),
    retry: false,
  });

  if (detail.isLoading) return <p role="status" className="px-4 py-6 text-sm text-muted">Loading settings…</p>;
  if (detail.isError) {
    return (
      <div className="px-4 py-6">
        <p role="alert" className="text-sm text-danger">
          {errorText(detail.error, "Settings could not be loaded.")}
        </p>
        <Button className="mt-3" type="button" variant="secondary" size="sm" onClick={() => void detail.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!detail.data) return null;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-6">
      <div>
        <h1 className="text-2xl font-semibold">{detail.data.community.name}</h1>
        <p className="mt-1 text-sm text-muted">
          {detail.data.community.visibility === "public" ? "Public" : "Private"} community. Ownership stays with the owner record.
        </p>
      </div>
      {permissions.has("ManageCommunity") ? <CommunityForm communityId={communityId} /> : null}
      <section>
        <h2 className="text-lg font-semibold">Roles</h2>
        {roles.isLoading ? <p className="mt-2 text-sm text-muted">Loading roles…</p> : null}
        {roles.isError ? <p className="mt-2 text-sm text-danger">{errorText(roles.error)}</p> : null}
        <ul className="mt-3 space-y-2">
          {roles.data?.roles.map((role) => (
            <li key={role.id} className="rounded-md border px-3 py-2 text-sm">
              <p className="font-medium">
                {role.name}
                {role.isDefault ? <span className="ml-2 text-xs text-muted">Default member role</span> : null}
              </p>
              <p className="text-xs text-muted">Allow: {role.allow.join(", ") || "none"}</p>
              <p className="text-xs text-muted">Deny: {role.deny.join(", ") || "none"}</p>
            </li>
          ))}
        </ul>
        {permissions.has("ManageRoles") ? <RoleForm communityId={communityId} canAdmin={permissions.has("Administrator")} /> : (
          <p className="mt-3 text-sm text-muted">You cannot manage roles.</p>
        )}
      </section>
      <section>
        <h2 className="text-lg font-semibold">Invites</h2>
        {permissions.has("CreateInvite") ? (
          <Invites communityId={communityId} invites={invites.data?.invites ?? []} failed={invites.isError ? errorText(invites.error) : null} />
        ) : (
          <p className="mt-2 text-sm text-muted">You cannot create invite links.</p>
        )}
      </section>
      {permissions.has("ManageCommunity") ? <CommunityBotsSection communityId={communityId} /> : null}
      {permissions.has("ManageChannels") ? (
        <CommunityWebhooksSection communityId={communityId} channels={detail.data.channels} />
      ) : null}
      <LeaveOrDelete communityId={communityId} canDelete={user?.id === detail.data.community.ownerId} />
    </div>
  );
}

function CommunityForm({ communityId }: { communityId: string }) {
  const detail = useQuery({ queryKey: ["community", communityId], queryFn: () => api.community(communityId) });
  const queryClient = useQueryClient();
  const community = detail.data?.community;
  const [name, setName] = useState(community?.name ?? "");
  const [description, setDescription] = useState(community?.description ?? "");
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api.updateCommunity(communityId, { name, description });
      await queryClient.invalidateQueries({ queryKey: ["community", communityId] });
      await queryClient.invalidateQueries({ queryKey: ["communities"] });
    } catch (caught) {
      setError(errorText(caught, "The community was not updated."));
    }
  }

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["community", communityId] });
    await queryClient.invalidateQueries({ queryKey: ["communities"] });
  }

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Details</h2>
      <ImageFileControl
        label="Icon"
        url={community?.iconUrl}
        size={128}
        frameClassName="h-16 w-16 rounded-md"
        onFile={async (file) => {
          await api.uploadCommunityIcon(communityId, file);
          await refresh();
        }}
        onRemove={async () => {
          await api.deleteCommunityIcon(communityId);
          await refresh();
        }}
      />
      <ImageFileControl
        label="Banner"
        url={community?.bannerUrl}
        size={960}
        frameClassName="h-24 w-full rounded-md"
        onFile={async (file) => {
          await api.uploadCommunityBanner(communityId, file);
          await refresh();
        }}
        onRemove={async () => {
          await api.deleteCommunityBanner(communityId);
          await refresh();
        }}
      />
      <form onSubmit={(event) => void save(event)} className="space-y-3">
        <Input value={name} onChange={(event) => setName(event.target.value)} aria-label="Community name" />
        <Input value={description} onChange={(event) => setDescription(event.target.value)} aria-label="Description" />
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <Button type="submit">Save details</Button>
      </form>
    </section>
  );
}

function RoleForm({ communityId, canAdmin }: { communityId: string; canAdmin: boolean }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [allow, setAllow] = useState<PermissionName[]>(["ViewChannel", "SendMessages"]);
  const [error, setError] = useState<string | null>(null);

  function toggle(bit: PermissionName) {
    setAllow((current) => (current.includes(bit) ? current.filter((item) => item !== bit) : [...current, bit]));
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api.createRole(communityId, { name, allow, deny: [] });
      setName("");
      await queryClient.invalidateQueries({ queryKey: ["roles", communityId] });
    } catch (caught) {
      setError(errorText(caught, "The role was not created."));
    }
  }

  const choices = BITS.filter((bit) => bit !== "Administrator" || canAdmin);

  return (
    <form onSubmit={(event) => void create(event)} className="mt-4 rounded-md border p-3">
      <p className="text-sm font-medium">New role</p>
      <Input className="mt-2" value={name} onChange={(event) => setName(event.target.value)} placeholder="Role name" aria-label="Role name" />
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        {choices.map((bit) => (
          <label key={bit} className="flex items-center gap-2">
            <input type="checkbox" checked={allow.includes(bit)} onChange={() => toggle(bit)} />
            {bit}
          </label>
        ))}
      </div>
      {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
      <Button className="mt-3" type="submit" size="sm" disabled={name.trim().length === 0}>
        Create role
      </Button>
    </form>
  );
}

function Invites({
  communityId,
  invites,
  failed,
}: {
  communityId: string;
  invites: Array<{ id: string; code: string }>;
  failed: string | null;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(failed);
  const [created, setCreated] = useState<string | null>(null);

  async function create() {
    setError(null);
    try {
      const invite = await api.createInvite(communityId, {});
      setCreated(`${window.location.origin}/invite/${invite.code}`);
      await queryClient.invalidateQueries({ queryKey: ["invites", communityId] });
    } catch (caught) {
      setError(errorText(caught, "The invite was not created."));
    }
  }

  return (
    <div className="mt-2 space-y-2">
      <Button type="button" size="sm" onClick={() => void create()}>
        Create invite link
      </Button>
      {created ? <p className="break-all text-sm">{created}</p> : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {invites.length === 0 ? <p className="text-sm text-muted">No active invites.</p> : null}
      <ul className="space-y-2">
        {invites.map((invite) => (
          <li key={invite.id} className="flex items-center justify-between gap-3 text-sm">
            <span className="truncate">{invite.code}</span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() =>
                void api.revokeInvite(communityId, invite.id).then(() => queryClient.invalidateQueries({ queryKey: ["invites", communityId] }))
              }
            >
              Revoke
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LeaveOrDelete({
  communityId,
  canDelete,
}: {
  communityId: string;
  canDelete: boolean;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  async function leave() {
    setError(null);
    try {
      await api.leaveCommunity(communityId);
      await queryClient.invalidateQueries({ queryKey: ["communities"] });
      navigate("/");
    } catch (caught) {
      setError(errorText(caught, "You are still in this community."));
    }
  }

  async function remove() {
    setError(null);
    try {
      await api.deleteCommunity(communityId);
      await queryClient.invalidateQueries({ queryKey: ["communities"] });
      navigate("/");
    } catch (caught) {
      setError(errorText(caught, "The community was not deleted."));
    }
  }

  return (
    <section>
      <h2 className="text-lg font-semibold">Membership</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={() => void leave()}>
          Leave
        </Button>
        {canDelete ? (
          <Button type="button" variant="danger" onClick={() => void remove()}>
            Delete community
          </Button>
        ) : null}
      </div>
      {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
    </section>
  );
}
