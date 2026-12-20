import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog } from "@/components/ui/dialog";
import { isTypingTarget, matchShortcut, SHORTCUTS, shortcutHint } from "@/lib/shortcuts";
import { useSession } from "@/stores/session";

export function ShellShortcuts() {
  const navigate = useNavigate();
  const setNavOpen = useSession((state) => state.setNavOpen);
  const [helpOpen, setHelpOpen] = useState(false);
  const platform = typeof navigator === "undefined" ? "" : navigator.platform;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const id = matchShortcut(event);
      if (!id) return;
      if (id === "search" && isTypingTarget(event.target)) return;
      if (id === "switcher") return;
      event.preventDefault();
      if (id === "help") {
        setHelpOpen((open) => !open);
        return;
      }
      setNavOpen(false);
      if (id === "settings") navigate("/settings");
      if (id === "search") navigate("/search");
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [navigate, setNavOpen]);

  if (!helpOpen) return null;
  return (
    <Dialog title="Keyboard shortcuts" onClose={() => setHelpOpen(false)}>
      <p className="text-sm text-muted">These shortcuts run actions the signed-in shell already has.</p>
      <ul className="mt-3 space-y-2">
        {SHORTCUTS.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 text-sm">
            <span>{item.action}</span>
            <kbd className="rounded-md border bg-surface-2 px-2 py-1 text-xs">{shortcutHint(item.id, platform)}</kbd>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">Escape closes a dialog, drawer, or this list. Shift+F10 or the menu key opens a context menu on a focused community, channel, person, or message.</p>
    </Dialog>
  );
}
