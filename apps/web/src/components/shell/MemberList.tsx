import type { PublicProfile } from "@7chat/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { StatusDot, statusLabel } from "@/components/people/StatusDot";
import { Button } from "@/components/ui/button";
import { ContextMenu, contextMenuFromEvent, contextMenuFromKeyboard, type ContextMenuItem } from "@/components/ui/context-menu";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/media";
import { errorText } from "@/lib/errors";
import { useSession } from "@/stores/session";
import { useLivePresence } from "@/stores/presence";

export function MemberList({ communityId }: { communityId: string }) {
  const live = useLivePresence((state) => state.byUser);
  const me = useSession((state) => state.user);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [menu, setMenu] = useState<{ x: number; y: number; items: ContextMenuItem[]; label: string } | null>(null);
  const members = useQuery({ queryKey: ["members", communityId], queryFn: () => api.members(communityId) });
  const roles = useQuery({ queryKey: ["roles", communityId], queryFn: () => api.roles(communityId) });
  const detail = useQuery({ queryKey: ["community", communityId], queryFn: () => api.community(communityId) });
  const canManage = detail.data?.permissions.includes("ManageRoles") ?? false;
  const canModerate = detail.data?.permissions.includes("ModerateMembers") ?? false;
  const iAmOwner = members.data?.members.some((member) => member.owner && member.user.id === me?.id) ?? false;
  const customRoles = roles.data?.roles.filter((role) => !role.isDefault) ?? [];

  return (
    <aside aria-label="People" className="px-3 py-4">
      <p className="px-2 text-xs font-medium uppercase tracking-[0.16em] text-muted">People</p>
      {members.isLoading ? (
        <p role="status" className="mt-3 px-2 text-sm text-muted">
          Loading people…
        </p>
      ) : null}
      {members.isError ? (
        <p role="alert" className="mt-3 px-2 text-sm text-danger">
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
          const items: ContextMenuItem[] = [
            {
              id: "profile",
              label: "View profile",
              onSelect: () => navigate(`/u/${member.user.username}`),
            },
            {
              id: "message",
              label: `Message @${member.user.username}`,
              disabled: member.user.id === me?.id || member.user.bot,
              onSelect: () => {
                void api.openConversation({ kind: "dm", username: member.user.username }).then((conversation) => {
                  void queryClient.invalidateQueries({ queryKey: ["conversations"] });
                  navigate(`/dm/${conversation.id}`);
                });
              },
            },
          ];
          return (
            <li
              key={member.user.id}
              className="rounded-md px-2 py-2"
              tabIndex={0}
              onContextMenu={(event) => {
                const point = contextMenuFromEvent(event);
                setMenu({ ...point, label: member.user.displayName, items });
              }}
              onKeyDown={(event) => {
                const point = contextMenuFromKeyboard(event);
                if (point) setMenu({ ...point, label: member.user.displayName, items });
              }}
            >
              <div className="flex items-center gap-2">
                <Avatar profile={member.user} />
                <div className="min-w-0">
                  <button
                    type="button"
                    className="truncate text-left text-sm font-medium"
                    style={{ color: member.user.accentColor }}
                    onClick={() => navigate(`/u/${member.user.username}`)}
                  >
                    {member.user.displayName}
                    {member.owner ? <span className="ml-1 text-[10px] uppercase text-muted">Owner</span> : null}
                    {member.user.bot ? <span className="ml-1 text-[10px] uppercase text-muted">Bot</span> : null}
                  </button>
                  <p className="flex items-center gap-1 truncate text-xs text-muted">
                    <StatusDot status={status} />
                    {member.user.customStatus || statusLabel(status)}
                  </p>
                  {member.timeoutUntil ? (
                    <p className="text-[11px] text-danger">Timed out until {new Date(member.timeoutUntil).toLocaleString()}</p>
                  ) : null}
                </div>
              </div>
              {member.user.id !== me?.id ? (
                <ReportPerson communityId={communityId} userId={member.user.id} />
              ) : null}
              {canModerate && member.user.id !== me?.id && (iAmOwner || !member.owner) ? (
                <ModerationForm
                  communityId={communityId}
                  userId={member.user.id}
                  onDone={() => void queryClient.invalidateQueries({ queryKey: ["members", communityId] })}
                />
              ) : null}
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
      {menu ? <ContextMenu x={menu.x} y={menu.y} label={menu.label} items={menu.items} onClose={() => setMenu(null)} /> : null}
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
    return <img src={mediaUrl(profile.avatarUrl, 64)} alt="" className="h-8 w-8 rounded-md object-cover" />;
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

function ReportPerson({ communityId, userId }: { communityId: string; userId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api.createReport({ targetType: "user", userId, communityId, reason });
      setSent(true);
      setOpen(false);
      setReason("");
    } catch (caught) {
      setError(errorText(caught, "The report was not filed."));
    }
  }

  if (sent) return <p className="mt-2 text-[11px] text-accent">Report filed.</p>;
  if (!open) {
    return (
      <button type="button" className="mt-2 text-[11px] text-muted underline" onClick={() => setOpen(true)}>
        Report
      </button>
    );
  }
  return (
    <form onSubmit={(event) => void submit(event)} className="mt-2 space-y-1">
      <Input value={reason} onChange={(event) => setReason(event.target.value)} aria-label="Report reason" placeholder="Reason" maxLength={500} />
      {error ? <p className="text-[11px] text-danger">{error}</p> : null}
      <Button type="submit" size="sm" disabled={reason.trim().length === 0}>
        Send report
      </Button>
    </form>
  );
}

function ModerationForm({
  communityId,
  userId,
  onDone,
}: {
  communityId: string;
  userId: string;
  onDone: () => void;
}) {
  const [action, setAction] = useState<"warn" | "timeout" | "kick" | "ban" | null>(null);
  const [reason, setReason] = useState("");
  const [until, setUntil] = useState(() => {
    const date = new Date(Date.now() + 60 * 60 * 1000);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 16);
  });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!action) return;
    setError(null);
    setNotice(null);
    try {
      if (action === "warn") await api.warnMember(communityId, { userId, reason });
      if (action === "kick") await api.kickMember(communityId, { userId, reason });
      if (action === "ban") await api.banMember(communityId, { userId, reason });
      if (action === "timeout") {
        const parsed = new Date(until);
        if (Number.isNaN(parsed.getTime())) {
          setError("Choose a time in the future.");
          return;
        }
        await api.timeoutMember(communityId, { userId, reason, until: parsed.toISOString() });
      }
      setNotice(action === "timeout" ? "Timeout saved." : "Saved.");
      setReason("");
      setAction(null);
      onDone();
    } catch (caught) {
      setError(errorText(caught, "That action did not change the server."));
    }
  }

  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-1">
        {(["warn", "timeout", "kick", "ban"] as const).map((item) => (
          <button
            key={item}
            type="button"
            className="rounded-md bg-surface-2 px-2 py-1 text-[11px] capitalize"
            onClick={() => {
              setAction(item);
              setError(null);
              setNotice(null);
            }}
          >
            {item}
          </button>
        ))}
      </div>
      {action ? (
        <form onSubmit={(event) => void submit(event)} className="mt-2 space-y-1">
          <Input value={reason} onChange={(event) => setReason(event.target.value)} aria-label="Moderation reason" placeholder="Reason" maxLength={500} required />
          {action === "timeout" ? (
            <Input type="datetime-local" value={until} onChange={(event) => setUntil(event.target.value)} aria-label="Timeout until" required />
          ) : null}
          <Button type="submit" size="sm" variant={action === "ban" || action === "kick" ? "danger" : "secondary"}>
            Confirm {action}
          </Button>
        </form>
      ) : null}
      {notice ? <p className="mt-1 text-[11px] text-accent">{notice}</p> : null}
      {error ? <p className="mt-1 text-[11px] text-danger">{error}</p> : null}
    </div>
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
