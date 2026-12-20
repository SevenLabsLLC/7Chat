export interface ShortcutEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat?: boolean;
  isComposing?: boolean;
}

export type ShortcutId = "switcher" | "help" | "settings" | "search";

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

export function matchShortcut(event: ShortcutEvent): ShortcutId | null {
  if (event.repeat || event.isComposing) return null;
  const chord = (event.ctrlKey || event.metaKey) && !(event.ctrlKey && event.metaKey);
  if (chord && !event.altKey && !event.shiftKey && (event.key === "k" || event.key === "K")) return "switcher";
  if (chord && !event.altKey && (event.key === "/" || event.key === "?")) return "help";
  if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.key === ",") return "settings";
  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.key === "/") return "search";
  return null;
}

export function shortcutHint(id: ShortcutId, platform: string): string {
  const mac = /Mac|iPhone|iPad|iPod/.test(platform);
  if (id === "switcher") return mac ? "⌘K" : "Ctrl+K";
  if (id === "help") return mac ? "⌘/" : "Ctrl+/";
  if (id === "settings") return "Alt+,";
  return "/";
}

export const SHORTCUTS: Array<{ id: ShortcutId; action: string }> = [
  { id: "switcher", action: "Jump to a community, channel, or conversation" },
  { id: "search", action: "Open message search" },
  { id: "settings", action: "Open user settings" },
  { id: "help", action: "Show keyboard shortcuts" },
];
