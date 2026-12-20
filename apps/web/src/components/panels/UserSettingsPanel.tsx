import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ThemeButton } from "@/components/a11y/Chrome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorState, LoadingState } from "@/components/ui/status";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { minutesToTime, timeToMinutes } from "@/lib/shell-prefs";
import { useSession } from "@/stores/session";

const sections = [
  { id: "account", label: "Account" },
  { id: "appearance", label: "Appearance" },
  { id: "notifications", label: "Notifications" },
  { id: "accessibility", label: "Accessibility" },
  { id: "voice", label: "Voice" },
] as const;

export function UserSettingsPanel() {
  const user = useSession((state) => state.user);
  const setUser = useSession((state) => state.setUser);
  const theme = useSession((state) => state.theme);
  const reducedMotion = useSession((state) => state.reducedMotion);
  const setReducedMotion = useSession((state) => state.setReducedMotion);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  if (!user) return null;

  async function signOut() {
    await api.logout();
    setUser(null);
    queryClient.setQueryData(["me"], { user: null });
    navigate("/sign-in");
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 md:flex-row">
      <nav aria-label="Settings sections" className="md:w-44 md:shrink-0">
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="mt-1 text-sm text-muted">Account, appearance, and the preferences this app already stores.</p>
        <ul className="mt-4 flex flex-wrap gap-2 md:flex-col">
          {sections.map((section) => (
            <li key={section.id}>
              <a className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-muted hover:bg-surface hover:text-foreground" href={`#${section.id}`}>
                {section.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 flex-1 space-y-8">
        <section id="account" className="scroll-mt-4">
          <h2 className="text-lg font-semibold">Account</h2>
          <p className="mt-1 text-sm text-muted">
            {user.displayName} · @{user.username}
          </p>
          <p className="mt-1 text-sm text-muted">{user.emailVerified ? "Email verified." : "Email is not verified."}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild>
              <Link to="/profile">Edit profile</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link to="/developers">Developer portal</Link>
            </Button>
            <Button type="button" variant="secondary" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        </section>
        <section id="appearance" className="scroll-mt-4">
          <h2 className="text-lg font-semibold">Appearance</h2>
          <p className="mt-1 text-sm text-muted">
            Theme and accent are saved in this browser. The current theme is {theme}. Profile accent color stays on the profile form.
          </p>
          <div className="mt-3">
            <ThemeButton />
          </div>
        </section>
        <section id="notifications" className="scroll-mt-4">
          <h2 className="text-lg font-semibold">Notifications</h2>
          <p className="mt-1 text-sm text-muted">
            Browser alerts are turned on from the notifications page, which is the only permission prompt. Quiet hours are stored on the account and are not applied.
          </p>
          <div className="mt-3">
            <Button asChild variant="secondary">
              <Link to="/notifications">Open notifications</Link>
            </Button>
          </div>
          <QuietHoursForm />
        </section>
        <section id="accessibility" className="scroll-mt-4">
          <h2 className="text-lg font-semibold">Accessibility</h2>
          <p className="mt-1 text-sm text-muted">
            The operating system reduced-motion setting still applies. This browser can also keep motion reduced.
          </p>
          <label className="mt-3 flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={(event) => setReducedMotion(event.target.checked)}
            />
            Reduce motion in this browser
          </label>
          <p className="mt-2 text-sm text-muted">High contrast is a theme. Open Appearance and choose High contrast.</p>
        </section>
        <section id="voice" className="scroll-mt-4">
          <h2 className="text-lg font-semibold">Voice</h2>
          <p className="mt-1 text-sm text-muted">
            Mute, deafen, camera, screen share, and capture quality stay on the call bar while a voice channel or call is connected. There is no separate saved voice preference on the account.
          </p>
        </section>
      </div>
    </div>
  );
}

function QuietHoursForm() {
  const queryClient = useQueryClient();
  const preferences = useQuery({ queryKey: ["notification-preferences"], queryFn: () => api.notificationPreferences() });
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [zone, setZone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!preferences.data) return;
    setStart(minutesToTime(preferences.data.quietHoursStart));
    setEnd(minutesToTime(preferences.data.quietHoursEnd));
    setZone(preferences.data.quietHoursZone ?? "");
  }, [preferences.data]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    const quietHoursStart = start ? timeToMinutes(start) : null;
    const quietHoursEnd = end ? timeToMinutes(end) : null;
    if ((start && quietHoursStart == null) || (end && quietHoursEnd == null)) {
      setError("Use a time such as 22:00.");
      return;
    }
    try {
      await api.updateNotificationPreferences({
        quietHoursStart,
        quietHoursEnd,
        quietHoursZone: zone.trim() ? zone.trim() : null,
      });
      await queryClient.invalidateQueries({ queryKey: ["notification-preferences"] });
      setSaved(true);
    } catch (caught) {
      setError(errorText(caught, "Quiet hours were not saved."));
    }
  }

  if (preferences.isLoading) return <div className="mt-4"><LoadingState>Loading notification preferences…</LoadingState></div>;
  if (preferences.isError) {
    return (
      <div className="mt-4">
        <ErrorState error={preferences.error} fallback="Notification preferences could not be loaded." onRetry={() => void preferences.refetch()} />
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void save(event)} className="mt-4 space-y-3 rounded-md border px-3 py-3">
      <h3 className="text-sm font-medium">Quiet hours</h3>
      <p className="text-xs text-muted">Saved on the account. They are not applied to alerts, email, or push.</p>
      <label className="block text-sm">
        <span className="text-muted">Start</span>
        <Input className="mt-1" value={start} onChange={(event) => setStart(event.target.value)} placeholder="22:00" inputMode="numeric" />
      </label>
      <label className="block text-sm">
        <span className="text-muted">End</span>
        <Input className="mt-1" value={end} onChange={(event) => setEnd(event.target.value)} placeholder="07:00" inputMode="numeric" />
      </label>
      <label className="block text-sm">
        <span className="text-muted">Time zone</span>
        <Input className="mt-1" value={zone} onChange={(event) => setZone(event.target.value)} placeholder="America/New_York" maxLength={64} />
      </label>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {saved ? <p className="text-sm text-accent">Saved. Quiet hours are still not applied.</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Save quiet hours</Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setStart("");
            setEnd("");
            setZone("");
          }}
        >
          Clear fields
        </Button>
      </div>
    </form>
  );
}
