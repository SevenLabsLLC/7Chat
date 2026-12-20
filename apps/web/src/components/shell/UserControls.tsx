import { useQueryClient } from "@tanstack/react-query";
import { Settings } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ThemeButton } from "@/components/a11y/Chrome";
import { StatusDot, statusLabel } from "@/components/people/StatusDot";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/media";
import { useSession } from "@/stores/session";
import { useLivePresence } from "@/stores/presence";

export function UserControls({ compact = false }: { compact?: boolean }) {
  const user = useSession((state) => state.user);
  const setUser = useSession((state) => state.setUser);
  const setNavOpen = useSession((state) => state.setNavOpen);
  const live = useLivePresence((state) => (user ? state.byUser[user.id] : undefined));
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  if (!user) return null;
  const status = live ?? user.status;
  const avatar = mediaUrl(user.avatarUrl, 64);

  async function signOut() {
    await api.logout();
    setUser(null);
    queryClient.setQueryData(["me"], { user: null });
    navigate("/sign-in");
  }

  const avatarNode = avatar ? (
    <img src={avatar} alt="" className="h-8 w-8 rounded-md object-cover" />
  ) : (
    <span
      className="grid h-8 w-8 place-items-center rounded-md text-xs font-semibold text-accent-foreground"
      style={{ background: user.accentColor }}
    >
      {user.displayName.slice(0, 1).toUpperCase()}
    </span>
  );

  if (compact) {
    return (
      <div className="flex flex-col items-center gap-2 border-t pt-2">
        <Tooltip label={`${user.displayName}, ${user.customStatus || statusLabel(status)}`}>
          <button
            type="button"
            aria-label="Open profile"
            className="flex h-11 w-11 items-center justify-center"
            onClick={() => {
              setNavOpen(false);
              navigate("/profile");
            }}
          >
            {avatarNode}
          </button>
        </Tooltip>
        <Tooltip label="User settings">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="User settings"
            onClick={() => {
              setNavOpen(false);
              navigate("/settings");
            }}
          >
            <Settings className="h-4 w-4" />
          </Button>
        </Tooltip>
        <Button type="button" variant="secondary" size="sm" className="h-auto min-h-9 whitespace-normal px-1 text-[11px]" aria-label="Sign out" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-3 space-y-2 border-t pt-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md px-1 text-left hover:bg-surface"
          onClick={() => {
            setNavOpen(false);
            navigate("/profile");
          }}
        >
          {avatarNode}
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{user.displayName}</span>
            <span className="flex items-center gap-1 truncate text-xs text-muted">
              <StatusDot status={status} />
              {user.customStatus || statusLabel(status)}
            </span>
          </span>
        </button>
        <Tooltip label="User settings">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="User settings"
            onClick={() => {
              setNavOpen(false);
              navigate("/settings");
            }}
          >
            <Settings className="h-4 w-4" />
          </Button>
        </Tooltip>
      </div>
      <div className="flex flex-wrap gap-2">
        <ThemeButton />
        <Button type="button" variant="secondary" size="sm" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    </div>
  );
}
