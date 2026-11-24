import type * as React from "react";
import { Menu, X } from "lucide-react";
import { Mark } from "@/components/brand/Mark";
import { Button } from "@/components/ui/button";
import { useSession } from "@/stores/session";

export function AppShell({ children }: { children: React.ReactNode }) {
  const navOpen = useSession((state) => state.navOpen);
  const setNavOpen = useSession((state) => state.setNavOpen);
  const theme = useSession((state) => state.theme);
  const toggleTheme = useSession((state) => state.toggleTheme);

  return (
    <div className="min-h-dvh bg-background">
      <header className="flex h-14 items-center justify-between border-b px-3 lg:hidden">
        <Button type="button" variant="ghost" size="icon" aria-label="Open navigation" onClick={() => setNavOpen(true)}>
          <Menu className="h-5 w-5" />
        </Button>
        <div className="flex items-center gap-2 text-accent">
          <Mark className="h-7 w-7" />
          <span className="font-semibold text-foreground">7Chat</span>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={toggleTheme}>
          {theme === "dark" ? "Light" : "Dark"}
        </Button>
      </header>

      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[4.5rem_16rem_minmax(0,1fr)]">
        <div className="hidden lg:block">
          <CommunityRail />
        </div>
        <div className="hidden border-r lg:block">
          <ChannelSidebar />
        </div>
        <div className="min-w-0">{children}</div>
      </div>

      {navOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/50"
            aria-label="Close navigation"
            onClick={() => setNavOpen(false)}
          />
          <div className="relative flex h-full w-[min(100%,22rem)] bg-background shadow-xl">
            <CommunityRail />
            <div className="min-w-0 flex-1 border-l">
              <div className="flex justify-end p-2">
                <Button type="button" variant="ghost" size="icon" aria-label="Close menu" onClick={() => setNavOpen(false)}>
                  <X className="h-5 w-5" />
                </Button>
              </div>
              <ChannelSidebar />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CommunityRail() {
  return (
    <nav aria-label="Communities" className="flex h-full w-[4.5rem] flex-col items-center gap-4 bg-surface py-4">
      <Mark className="h-9 w-9 text-accent" />
      <button
        type="button"
        aria-current="page"
        className="flex h-11 w-11 items-center justify-center rounded-md border border-accent/50 bg-surface-2 text-xs font-semibold text-accent"
      >
        Home
      </button>
      <p className="px-1 text-center text-[10px] uppercase leading-tight tracking-wide text-muted">Later</p>
    </nav>
  );
}

function ChannelSidebar() {
  return (
    <aside aria-label="Channels" className="flex h-full flex-col bg-background px-4 py-5">
      <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted">Channels</p>
      <h2 className="mt-2 text-lg font-semibold">Your space</h2>
      <div className="mt-6 rounded-md border border-dashed px-3 py-4 text-sm text-muted">
        No channels yet. Messaging is a later milestone, so this column is only layout.
      </div>
    </aside>
  );
}
