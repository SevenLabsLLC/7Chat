import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Menu, PanelLeft, PanelRight, Users, X } from "lucide-react";
import { Mark } from "@/components/brand/Mark";
import { QuickSwitcher } from "@/components/shell/QuickSwitcher";
import { ShellShortcuts } from "@/components/shell/ShellShortcuts";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { useLayer } from "@/lib/layer";
import { clampPane, readPane, writePane } from "@/lib/panes";
import { useRealtime } from "@/lib/realtime";
import { useSession } from "@/stores/session";

const SIDEBAR_KEY = "7chat-sidebar-width";
const MEMBERS_KEY = "7chat-members-width";
const PANE_MIN = 200;
const PANE_MAX = 420;
const PANE_DEFAULT = 256;

export function AppShell({
  rail,
  sidebar,
  members,
  children,
}: {
  rail: ReactNode;
  sidebar: ReactNode;
  members: ReactNode | null;
  children: ReactNode;
}) {
  const navOpen = useSession((state) => state.navOpen);
  const setNavOpen = useSession((state) => state.setNavOpen);
  const membersOpen = useSession((state) => state.membersOpen);
  const setMembersOpen = useSession((state) => state.setMembersOpen);
  const sidebarCollapsed = useSession((state) => state.sidebarCollapsed);
  const setSidebarCollapsed = useSession((state) => state.setSidebarCollapsed);
  const membersCollapsed = useSession((state) => state.membersCollapsed);
  const setMembersCollapsed = useSession((state) => state.setMembersCollapsed);
  const user = useSession((state) => state.user);
  const { connected } = useRealtime();
  const [verifyNote, setVerifyNote] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState(() => readPane(SIDEBAR_KEY, PANE_MIN, PANE_MAX, PANE_DEFAULT));
  const [membersWidth, setMembersWidth] = useState(() => readPane(MEMBERS_KEY, PANE_MIN, PANE_MAX, PANE_DEFAULT));

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const apply = () => {
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      document.documentElement.style.setProperty("--keyboard-inset", `${Math.round(inset)}px`);
    };
    apply();
    viewport.addEventListener("resize", apply);
    viewport.addEventListener("scroll", apply);
    return () => {
      viewport.removeEventListener("resize", apply);
      viewport.removeEventListener("scroll", apply);
    };
  }, []);

  useEffect(() => {
    if (!navOpen && !membersOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [membersOpen, navOpen]);

  function setSidebar(next: number) {
    const width = clampPane(next, PANE_MIN, PANE_MAX, PANE_DEFAULT);
    setSidebarWidth(width);
    writePane(SIDEBAR_KEY, width);
  }

  function setMembers(next: number) {
    const width = clampPane(next, PANE_MIN, PANE_MAX, PANE_DEFAULT);
    setMembersWidth(width);
    writePane(MEMBERS_KEY, width);
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-3 md:hidden">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-11 w-11"
          aria-label="Open navigation"
          aria-expanded={navOpen}
          onClick={() => setNavOpen(true)}
        >
          <Menu className="h-5 w-5" />
        </Button>
        <div className="flex items-center gap-2 text-accent">
          <Mark className="h-7 w-7" />
          <span className="font-semibold text-foreground">7Chat</span>
        </div>
        <div className="flex items-center gap-1">
          {members ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-11 w-11"
              aria-label="Show people"
              aria-expanded={membersOpen}
              onClick={() => setMembersOpen(true)}
            >
              <Users className="h-5 w-5" />
            </Button>
          ) : (
            <span className="w-11" />
          )}
        </div>
      </header>

      {user && !user.emailVerified ? (
        <div role="status" className="flex flex-wrap items-center justify-center gap-3 border-b bg-surface px-4 py-2 text-center text-xs">
          <p>This account's email is not verified.</p>
          <button
            type="button"
            className="min-h-11 font-medium text-accent"
            onClick={() => {
              setVerifyError(null);
              void api
                .requestEmailVerification()
                .then(() => setVerifyNote(`Verification message queued for ${user.email}.`))
                .catch((error: unknown) => setVerifyError(errorText(error, "The verification message was not queued.")));
            }}
          >
            Send verification message
          </button>
          {verifyNote ? <p className="text-muted">{verifyNote}</p> : null}
          {verifyError ? <p className="text-danger">{verifyError}</p> : null}
        </div>
      ) : null}

      {!connected ? (
        <p role="status" className="border-b bg-surface px-4 py-2 text-center text-xs text-muted">
          Live updates are disconnected. Messages you send are still saved. This view loads anything it missed when the socket reconnects.
        </p>
      ) : null}

      <div
        className={[
          members ? "shell-grid has-members" : "shell-grid",
          sidebarCollapsed ? "sidebar-collapsed" : "",
          members && membersCollapsed ? "members-collapsed" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        style={{ ["--sidebar-width" as string]: `${sidebarWidth}px`, ["--members-width" as string]: `${membersWidth}px` }}
      >
        <div className="shell-rail min-h-0">{rail}</div>
        <div className="shell-sidebar">
          {sidebarCollapsed ? (
            <div className="flex h-full items-start justify-center py-3">
              <Tooltip label="Show channels">
                <Button type="button" variant="ghost" size="icon" aria-label="Show channels" aria-expanded={false} onClick={() => setSidebarCollapsed(false)}>
                  <PanelLeft className="h-4 w-4" />
                </Button>
              </Tooltip>
            </div>
          ) : (
            sidebar
          )}
        </div>
        <PaneHandle className="shell-handle" label="Resize channel list" value={sidebarWidth} onChange={setSidebar} />
        <main id="main" tabIndex={-1} className="shell-main">
          <div className="hidden items-center justify-between gap-2 border-b px-2 py-1 md:flex">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={!sidebarCollapsed}
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            >
              <PanelLeft className="h-4 w-4" />
              {sidebarCollapsed ? "Show channels" : "Hide channels"}
            </Button>
            {members ? (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="hidden xl:inline-flex"
                  aria-expanded={!membersCollapsed}
                  onClick={() => setMembersCollapsed(!membersCollapsed)}
                >
                  <PanelRight className="h-4 w-4" />
                  {membersCollapsed ? "Show people" : "Hide people"}
                </Button>
                <Button type="button" variant="ghost" size="sm" className="xl:hidden" aria-expanded={membersOpen} onClick={() => setMembersOpen(true)}>
                  <Users className="h-4 w-4" />
                  People
                </Button>
              </div>
            ) : null}
          </div>
          {children}
        </main>
        {members ? (
          <PaneHandle className="shell-member-handle" label="Resize people list" value={membersWidth} invert onChange={setMembers} />
        ) : null}
        {members ? (
          <div className="shell-members">
            {membersCollapsed ? (
              <div className="flex h-full items-start justify-center py-3">
                <Tooltip label="Show people">
                  <Button type="button" variant="ghost" size="icon" aria-label="Show people list" aria-expanded={false} onClick={() => setMembersCollapsed(false)}>
                    <PanelRight className="h-4 w-4" />
                  </Button>
                </Tooltip>
              </div>
            ) : (
              members
            )}
          </div>
        ) : null}
      </div>

      {navOpen ? (
        <NavDrawer onClose={() => setNavOpen(false)}>
          <div className="flex h-full min-h-0 w-[4.5rem] shrink-0 flex-col">
            <div className="min-h-0 flex-1">{rail}</div>
            <Button type="button" variant="ghost" size="sm" className="m-2 hidden md:inline-flex" onClick={() => setNavOpen(false)}>
              Close
            </Button>
          </div>
          <div className="flex min-w-0 flex-1 flex-col border-l md:hidden">
            <div className="flex items-center justify-between gap-2 p-2">
              <p className="px-2 text-sm font-medium">Menu</p>
              <Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label="Close menu" onClick={() => setNavOpen(false)}>
                <X className="h-5 w-5" />
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{sidebar}</div>
          </div>
        </NavDrawer>
      ) : null}

      {members && membersOpen ? <PeopleDrawer onClose={() => setMembersOpen(false)}>{members}</PeopleDrawer> : null}
      <QuickSwitcher />
      <ShellShortcuts />
    </div>
  );
}

function NavDrawer({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const panelRef = useLayer<HTMLDivElement>(true, onClose);
  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <button type="button" className="absolute inset-0 bg-black/50" aria-label="Close navigation" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        tabIndex={-1}
        className="relative flex h-full w-[min(100%,22rem)] bg-background shadow-xl outline-none md:w-[4.5rem]"
      >
        {children}
      </div>
    </div>
  );
}

function PeopleDrawer({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const panelRef = useLayer<HTMLDivElement>(true, onClose);
  return (
    <div className="fixed inset-0 z-40 xl:hidden">
      <button type="button" className="absolute inset-0 bg-black/50" aria-label="Close people" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="People"
        tabIndex={-1}
        className="absolute inset-y-0 right-0 w-[min(100%,18rem)] overflow-y-auto border-l bg-background shadow-xl outline-none"
      >
        <div className="flex justify-end p-2">
          <Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label="Close people" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}

function PaneHandle({
  className,
  label,
  value,
  invert = false,
  onChange,
}: {
  className: string;
  label: string;
  value: number;
  invert?: boolean;
  onChange: (next: number) => void;
}) {
  const drag = useRef<{ startX: number; start: number } | null>(null);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, start: value };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const delta = event.clientX - drag.current.startX;
    onChange(drag.current.start + (invert ? -delta : delta));
  }

  return (
    <div
      className={className}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={PANE_MIN}
      aria-valuemax={PANE_MAX}
      aria-valuenow={value}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 32 : 16;
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          onChange(value + (invert ? step : -step));
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          onChange(value + (invert ? -step : step));
        }
      }}
    />
  );
}
