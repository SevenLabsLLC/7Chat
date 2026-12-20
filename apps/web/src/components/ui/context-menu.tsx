import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { useLayer } from "@/lib/layer";

export interface ContextMenuItem {
  id: string;
  label: string;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export function ContextMenu({
  x,
  y,
  label,
  items,
  onClose,
}: {
  x: number;
  y: number;
  label: string;
  items: ContextMenuItem[];
  onClose: () => void;
}) {
  const ref = useLayer<HTMLDivElement>(true, onClose);
  const enabled = items.filter((item) => !item.disabled);
  const active = useRef(0);

  useEffect(() => {
    const first = ref.current?.querySelector<HTMLElement>("[role='menuitem']:not([disabled])");
    first?.focus();
  }, [ref]);

  function onKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    const nodes = Array.from(ref.current?.querySelectorAll<HTMLElement>("[role='menuitem']:not([disabled])") ?? []);
    if (nodes.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      active.current = (active.current + delta + nodes.length) % nodes.length;
      nodes[active.current]?.focus();
    }
  }

  const left = Math.min(x, typeof window === "undefined" ? x : window.innerWidth - 220);
  const top = Math.min(y, typeof window === "undefined" ? y : window.innerHeight - 16 - enabled.length * 40);

  return (
    <div className="fixed inset-0 z-50" onMouseDown={onClose}>
      <div
        ref={ref}
        role="menu"
        aria-label={label}
        tabIndex={-1}
        className="absolute min-w-48 rounded-md border bg-surface py-1 shadow-lg outline-none"
        style={{ left: Math.max(8, left), top: Math.max(8, top) }}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={onKey}
      >
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            className={`flex min-h-10 w-full items-center px-3 text-left text-sm ${
              item.danger ? "text-danger" : "text-foreground"
            } hover:bg-surface-2 disabled:opacity-50`}
            onClick={() => {
              item.onSelect();
              onClose();
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function contextMenuFromEvent(event: { preventDefault(): void; clientX: number; clientY: number }): { x: number; y: number } {
  event.preventDefault();
  return { x: event.clientX, y: event.clientY };
}

export function contextMenuFromKeyboard(
  event: { key: string; shiftKey: boolean; preventDefault(): void; currentTarget: EventTarget | null },
): { x: number; y: number } | null {
  if (event.key !== "ContextMenu" && !(event.key === "F10" && event.shiftKey)) {
    return null;
  }
  event.preventDefault();
  const node = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
  const rect = node?.getBoundingClientRect();
  return { x: rect?.left ?? 8, y: rect?.bottom ?? 8 };
}

export function MenuHost({ menu }: { menu: ReactNode }) {
  return menu;
}
