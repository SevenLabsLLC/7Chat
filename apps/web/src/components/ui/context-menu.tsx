import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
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
  const active = useRef(0);
  const [pos, setPos] = useState({ left: x, top: y });

  useEffect(() => {
    const first = ref.current?.querySelector<HTMLElement>("[role='menuitem']:not([disabled])");
    first?.focus();
  }, [ref]);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    let left = x;
    let top = y;
    if (left + rect.width > window.innerWidth - 8) left = window.innerWidth - rect.width - 8;
    if (top + rect.height > window.innerHeight - 8) top = window.innerHeight - rect.height - 8;
    setPos({ left: Math.max(8, left), top: Math.max(8, top) });
  }, [items.length, ref, x, y]);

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

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50" onMouseDown={onClose}>
      <div
        ref={ref}
        role="menu"
        aria-label={label}
        tabIndex={-1}
        className="absolute max-h-[min(24rem,calc(100vh-16px))] min-w-48 overflow-y-auto rounded-md border bg-surface py-1 shadow-lg outline-none"
        style={{ left: pos.left, top: pos.top }}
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
    </div>,
    document.body,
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
