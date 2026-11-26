import type { PresenceStatus } from "@7chat/types";

const color: Record<PresenceStatus, string> = {
  online: "bg-status-online",
  idle: "bg-status-idle",
  dnd: "bg-danger",
  offline: "bg-muted",
};

const label: Record<PresenceStatus, string> = {
  online: "Online",
  idle: "Idle",
  dnd: "Do not disturb",
  offline: "Offline",
};

export function StatusDot({ status }: { status: PresenceStatus }) {
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${color[status]}`} title={label[status]} aria-label={label[status]} />;
}

export function statusLabel(status: PresenceStatus) {
  return label[status];
}
