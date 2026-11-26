import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/stores/session";

export function SkipLink() {
  return (
    <a className="skip-link" href="#main">
      Skip to content
    </a>
  );
}

export function OfflineNotice() {
  const online = useOnline();
  if (online) return null;
  return (
    <p role="status" className="border-b bg-surface px-4 py-2 text-center text-xs">
      You are offline. This shell can load from the cache. Messages, sign-in, and voice need a connection.
    </p>
  );
}

export function ThemeButton() {
  const theme = useSession((state) => state.theme);
  const toggleTheme = useSession((state) => state.toggleTheme);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-pressed={theme === "dark"}
      aria-label={`Switch to ${next} theme`}
      onClick={toggleTheme}
    >
      {theme === "dark" ? "Light" : "Dark"}
    </Button>
  );
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const markOnline = () => setOnline(true);
    const markOffline = () => setOnline(false);
    window.addEventListener("online", markOnline);
    window.addEventListener("offline", markOffline);
    return () => {
      window.removeEventListener("online", markOnline);
      window.removeEventListener("offline", markOffline);
    };
  }, []);
  return online;
}

/** Focus the panel once, and close it on Escape. Restores the control that opened it. */
export function useDismissible(onClose: () => void, node: { current: HTMLElement | null }): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusable =
      node.current?.querySelector<HTMLElement>("input, select, textarea") ??
      node.current?.querySelector<HTMLElement>("button, [href]");
    (focusable ?? node.current)?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onCloseRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [node]);
}
