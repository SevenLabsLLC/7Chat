import type { PublicProfile } from "@7chat/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StatusDot, statusLabel } from "@/components/people/StatusDot";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { useLivePresence } from "@/stores/presence";

export function MemberList({ communityId }: { communityId: string }) {
  const live = useLivePresence((state) => state.byUser);
  const queryClient = useQueryClient();
  const members = useQuery({ queryKey: ["members", communityId], queryFn: () => api.members(communityId) });
  const roles = useQuery({ queryKey: ["roles", communityId], queryFn: () => api.roles(communityId) });
  const detail = useQuery({ queryKey: ["community", communityId], queryFn: () => api.community(communityId) });
  const canManage = detail.data?.permissions.includes("ManageRoles") ?? false;
  const customRoles = roles.data?.roles.filter((role) => !role.isDefault) ?? [];

  return (
    <aside aria-label="People" className="px-3 py-4">
      <p className="px-2 text-xs font-medium uppercase tracking-[0.16em] text-muted">People</p>
      {members.isLoading ? <p className="mt-3 px-2 text-sm text-muted">Loading people…</p> : null}
      {members.isError ? (
        <p className="mt-3 px-2 text-sm text-danger">
          {errorText(members.error, "People could not be loaded.")}{" "}
          <button type="button" className="underline" onClick={() => void members.refetch()}>
            Retry
          </button>
        </p>
      ) : null}
      {members.data?.members.length === 0 ? <p className="mt-3 px-2 text-sm text-muted">No members yet.</p> : null}
      <ul className="mt-3 space-y-2">
        {members.data?.members.map((member) => {
          const status = live[member.user.id] ?? member.user.status;
          return (
            <li key={member.user.id} className="rounded-md px-2 py-2">
              <div className="flex items-center gap-2">
                <Avatar profile={member.user} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium" style={{ color: member.user.accentColor }}>
                    {member.user.displayName}
                    {member.owner ? <span className="ml-1 text-[10px] uppercase text-muted">Owner</span> : null}
                  </p>
                  <p className="flex items-center gap-1 truncate text-xs text-muted">
                    <StatusDot status={status} />
                    {member.user.customStatus || statusLabel(status)}
                  </p>
                </div>
              </div>
              {canManage && customRoles.length > 0 ? (
                <RolePicker
                  communityId={communityId}
                  userId={member.user.id}
                  roleIds={member.roleIds}
                  roles={customRoles.map((role) => ({ id: role.id, name: role.name }))}
                  onSaved={() => void queryClient.invalidateQueries({ queryKey: ["members", communityId] })}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

export function ProfileList({ people, empty }: { people: PublicProfile[]; empty: string }) {
  const live = useLivePresence((state) => state.byUser);
  if (people.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ul className="space-y-2">
      {people.map((person) => {
        const status = live[person.id] ?? person.status;
        return (
          <li key={person.id} className="flex items-center gap-3 rounded-md border bg-surface px-3 py-2">
            <Avatar profile={person} />
            <div className="min-w-0">
              <p className="truncate font-medium" style={{ color: person.accentColor }}>
                {person.displayName}
              </p>
              <p className="flex items-center gap-1 text-xs text-muted">
                <StatusDot status={status} />@{person.username}
                {person.customStatus ? ` · ${person.customStatus}` : ""}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Avatar({ profile }: { profile: PublicProfile }) {
  if (profile.avatarUrl) {
    return <img src={profile.avatarUrl} alt="" className="h-8 w-8 rounded-md object-cover" />;
  }
  return (
    <span
      className="grid h-8 w-8 place-items-center rounded-md text-xs font-semibold text-accent-foreground"
      style={{ background: profile.accentColor }}
    >
      {profile.displayName.slice(0, 1).toUpperCase()}
    </span>
  );
}

function RolePicker({
  communityId,
  userId,
  roleIds,
  roles,
  onSaved,
}: {
  communityId: string;
  userId: string;
  roleIds: string[];
  roles: Array<{ id: string; name: string }>;
  onSaved: () => void;
}) {
  const [roleId, setRoleId] = useState(roles[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setError(null);
    try {
      const next = roleIds.includes(roleId) ? roleIds : [...roleIds, roleId];
      await api.assignRoles(communityId, userId, { roleIds: next });
      onSaved();
    } catch (caught) {
      setError(errorText(caught, "The role was not assigned."));
    }
  }

  return (
    <div className="mt-2">
      <div className="flex gap-2">
        <select value={roleId} onChange={(event) => setRoleId(event.target.value)} className="h-8 min-w-0 flex-1 rounded-md border bg-surface px-2 text-xs">
          {roles.map((role) => (
            <option key={role.id} value={role.id}>
              {role.name}
            </option>
          ))}
        </select>
        <Button type="button" size="sm" variant="secondary" onClick={() => void add()}>
          Assign
        </Button>
      </div>
      {error ? <p className="mt-1 text-xs text-danger">{error}</p> : null}
    </div>
  );
}
