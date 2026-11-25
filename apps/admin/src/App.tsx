import type * as React from "react";
import { ApiError, SevenChatClient } from "@7chat/sdk";
import type { AdminCommunityRow, AdminUserRow, PublicUser } from "@7chat/types";
import { loginSchema } from "@7chat/validation";
import { useEffect, useState } from "react";

const api = new SevenChatClient({ baseUrl: import.meta.env.VITE_API_BASE_URL ?? "" });

export function App() {
  const [user, setUser] = useState<PublicUser | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void api
      .me()
      .then((result) => {
        if (!cancelled) setUser(result.user);
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        if (caught instanceof ApiError && caught.status === 401) setUser(null);
        else setError(caught instanceof Error ? caught.message : "The API did not answer.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error && user === undefined) {
    return (
      <main className="shell">
        <h1>7Chat staff</h1>
        <p className="danger">{error}</p>
      </main>
    );
  }
  if (user === undefined) {
    return (
      <main className="shell">
        <p className="muted">Opening staff tools…</p>
      </main>
    );
  }
  if (!user) return <SignIn onSignedIn={setUser} />;
  if (!user.staff) {
    return (
      <main className="shell">
        <h1>7Chat staff</h1>
        <p>Signed in as {user.username}. This account is not staff, so these tools stay closed.</p>
        <button
          className="secondary"
          type="button"
          onClick={() => {
            void api.logout().finally(() => setUser(null));
          }}
        >
          Sign out
        </button>
      </main>
    );
  }
  return <Desk user={user} onSignOut={() => setUser(null)} />;
}

function SignIn({ onSignedIn }: { onSignedIn: (user: PublicUser) => void }) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = loginSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const session = await api.login(parsed.data);
      onSignedIn(session.user);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not sign in");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="shell">
      <form className="card" onSubmit={onSubmit} style={{ maxWidth: 420 }}>
        <h1>7Chat staff</h1>
        <p className="muted">Staff is a server flag. Signing in does not grant it.</p>
        <label>
          Email or username
          <input value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
          />
        </label>
        {error ? <p className="danger">{error}</p> : null}
        <button type="submit" disabled={pending}>
          {pending ? "Signing in" : "Sign in"}
        </button>
      </form>
    </main>
  );
}

function Desk({ user, onSignOut }: { user: PublicUser; onSignOut: () => void }) {
  const [users, setUsers] = useState<AdminUserRow[] | null>(null);
  const [communities, setCommunities] = useState<AdminCommunityRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function load() {
    setError(null);
    try {
      const [userPage, communityPage] = await Promise.all([api.adminUsers(), api.adminCommunities()]);
      setUsers(userPage.users);
      setCommunities(communityPage.communities);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Staff data could not be loaded.");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <main className="shell">
      <header style={{ display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "center" }}>
        <div>
          <h1 style={{ marginBottom: 0 }}>7Chat staff</h1>
          <p className="muted">Signed in as {user.username}. This list is the latest 100 rows.</p>
        </div>
        <button
          className="secondary"
          type="button"
          onClick={() => {
            void api.logout().finally(onSignOut);
          }}
        >
          Sign out
        </button>
      </header>
      {error ? <p className="danger">{error}</p> : null}
      {notice ? <p className="muted">{notice}</p> : null}
      <section>
        <h2>Accounts</h2>
        {users === null ? <p className="muted">Loading accounts…</p> : null}
        {users && users.length === 0 ? <p className="muted">No accounts.</p> : null}
        {users && users.length > 0 ? (
          <table>
            <thead>
              <tr>
                <th>Account</th>
                <th>Email</th>
                <th>Verified</th>
                <th>Staff</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {users.map((row) => (
                <tr key={row.id}>
                  <td>
                      {row.username}
                      <div className="muted">{row.displayName}</div>
                    </td>
                  <td>{row.email}</td>
                  <td>{row.emailVerified ? "Yes" : "No"}</td>
                  <td>{row.staff ? "Yes" : "No"}</td>
                  <td>
                    <button
                      className="danger"
                      type="button"
                      onClick={() => {
                        void api
                          .revokeUserSessions(row.id)
                          .then((result) => {
                            setNotice(`Revoked ${result.revoked} session${result.revoked === 1 ? "" : "s"} for ${row.username}.`);
                          })
                          .catch((caught: unknown) => {
                            setError(caught instanceof ApiError ? caught.message : "Sessions were not revoked.");
                          });
                      }}
                    >
                      Revoke sessions
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </section>
      <section>
        <h2>Communities</h2>
        {communities === null ? <p className="muted">Loading communities…</p> : null}
        {communities && communities.length === 0 ? <p className="muted">No communities yet.</p> : null}
        {communities && communities.length > 0 ? (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Visibility</th>
                <th>Owner</th>
                <th>Members</th>
              </tr>
            </thead>
            <tbody>
              {communities.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>{row.visibility}</td>
                  <td>{row.ownerUsername}</td>
                  <td>{row.memberCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </section>
    </main>
  );
}
