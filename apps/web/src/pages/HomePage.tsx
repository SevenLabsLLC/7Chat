import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppShell } from "@/components/shell/AppShell";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useSession } from "@/stores/session";

export function HomePage() {
  const user = useSession((state) => state.user);
  const setUser = useSession((state) => state.setUser);
  const theme = useSession((state) => state.theme);
  const toggleTheme = useSession((state) => state.toggleTheme);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    try {
      await api.logout();
    } finally {
      setUser(null);
      queryClient.setQueryData(["me"], { user: null });
      navigate("/sign-in");
      setPending(false);
    }
  }

  return (
    <AppShell>
      <main className="mx-auto flex max-w-3xl flex-col gap-8 px-5 py-8 sm:px-8">
        <div className="hidden items-center justify-end lg:flex">
          <Button type="button" variant="secondary" size="sm" onClick={toggleTheme}>
            {theme === "dark" ? "Use light theme" : "Use dark theme"}
          </Button>
        </div>
        <section className="rounded-lg border bg-surface px-6 py-8">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-accent">Signed in</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Hello, {user?.displayName ?? "there"}.</h1>
          <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted">Username</dt>
              <dd className="mt-1 font-medium">{user?.username}</dd>
            </div>
            <div>
              <dt className="text-muted">Email</dt>
              <dd className="mt-1 font-medium">{user?.email}</dd>
            </div>
            <div>
              <dt className="text-muted">Email verification</dt>
              <dd className="mt-1 font-medium">{user?.emailVerified ? "Verified" : "Not verified yet"}</dd>
            </div>
          </dl>
          <Button className="mt-8" variant="secondary" type="button" onClick={signOut} disabled={pending}>
            {pending ? "Signing out" : "Sign out"}
          </Button>
        </section>
        <section className="rounded-lg border border-dashed px-6 py-6 text-sm text-muted">
          The community rail and channel list are chrome for later milestones. There is no message history, no
          voice, and no end-to-end encryption in this build.
        </section>
      </main>
    </AppShell>
  );
}
