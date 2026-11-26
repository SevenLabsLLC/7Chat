import { useRef, useState, type ReactNode } from "react";
import { Menu, Users, X } from "lucide-react";
import { ThemeButton, useDismissible } from "@/components/a11y/Chrome";
import { Mark } from "@/components/brand/Mark";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { useRealtime } from "@/lib/realtime";
import { useSession } from "@/stores/session";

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
  const user = useSession((state) => state.user);
  const { connected } = useRealtime();
  const [verifyNote, setVerifyNote] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const columns = members
    ? "lg:grid-cols-[4.5rem_16rem_minmax(0,1fr)] xl:grid-cols-[4.5rem_16rem_minmax(0,1fr)_16rem]"
    : "lg:grid-cols-[4.5rem_16rem_minmax(0,1fr)]";

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-3 lg:hidden">
        <Button type="button" variant="ghost" size="icon" aria-label="Open navigation" onClick={() => setNavOpen(true)}>
          <Menu className="h-5 w-5" />
        </Button>
        <div className="flex items-center gap-2 text-accent">
          <Mark className="h-7 w-7" />
          <span className="font-semibold text-foreground">7Chat</span>
        </div>
        <div className="flex items-center gap-1">
          {members ? (
            <Button type="button" variant="ghost" size="icon" aria-label="Show people" onClick={() => setMembersOpen(true)}>
              <Users className="h-5 w-5" />
            </Button>
          ) : (
            <span className="w-10" />
          )}
        </div>
      </header>

      {user && !user.emailVerified ? (
        <div role="status" className="flex flex-wrap items-center justify-center gap-3 border-b bg-surface px-4 py-2 text-center text-xs">
          <p>This account's email is not verified.</p>
          <button
            type="button"
            className="font-medium text-accent"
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
          Live updates are disconnected. Messages you send are still saved. This view catches up when the socket reconnects.
        </p>
      ) : null}

      <div className={`grid min-h-0 flex-1 ${columns}`}>
        <div className="hidden min-h-0 lg:block">{rail}</div>
        <div className="hidden min-h-0 overflow-y-auto border-r lg:block">{sidebar}</div>
        <main id="main" tabIndex={-1} className="flex min-h-0 min-w-0 flex-col outline-none">
          {children}
        </main>
        {members ? <div className="hidden min-h-0 overflow-y-auto border-l xl:block">{members}</div> : null}
      </div>

      {navOpen ? (
        <NavDrawer onClose={() => setNavOpen(false)}>
          {rail}
          <div className="flex min-w-0 flex-1 flex-col border-l">
            <div className="flex items-center justify-between gap-2 p-2">
              <p className="px-2 text-sm font-medium">Menu</p>
              <div className="flex items-center gap-1">
                <ThemeButton />
                <Button type="button" variant="ghost" size="icon" aria-label="Close menu" onClick={() => setNavOpen(false)}>
                  <X className="h-5 w-5" />
                </Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{sidebar}</div>
          </div>
        </NavDrawer>
      ) : null}

      {members && membersOpen ? (
        <PeopleDrawer onClose={() => setMembersOpen(false)}>{members}</PeopleDrawer>
      ) : null}
    </div>
  );
}

function NavDrawer({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDismissible(onClose, panelRef);
  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <button type="button" className="absolute inset-0 bg-black/50" aria-label="Close navigation" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        tabIndex={-1}
        className="relative flex h-full w-[min(100%,22rem)] bg-background shadow-xl outline-none"
      >
        {children}
      </div>
    </div>
  );
}

function PeopleDrawer({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDismissible(onClose, panelRef);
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
          <Button type="button" variant="ghost" size="icon" aria-label="Close people" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
