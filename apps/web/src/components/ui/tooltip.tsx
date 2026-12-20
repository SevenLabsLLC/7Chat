import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

let keyboardFocus = false;
let activeTooltip: string | null = null;
const listeners = new Set<() => void>();

function setActiveTooltip(id: string | null) {
  activeTooltip = id;
  for (const listener of listeners) listener();
}

if (typeof window !== "undefined") {
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Tab" || event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "ArrowLeft" || event.key === "ArrowRight") {
        keyboardFocus = true;
      }
    },
    true,
  );
  window.addEventListener(
    "pointerdown",
    () => {
      keyboardFocus = false;
    },
    true,
  );
}

export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useEffect(() => {
    const sync = () => setOpen(activeTooltip === id);
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
      if (activeTooltip === id) setActiveTooltip(null);
    };
  }, [id]);

  function show() {
    const rect = anchor.current?.getBoundingClientRect();
    if (!rect) return;
    const left = Math.min(rect.right + 8, window.innerWidth - 16);
    const top = rect.top + rect.height / 2;
    setPos({ top, left });
    setActiveTooltip(id);
  }

  function hide() {
    if (activeTooltip === id) setActiveTooltip(null);
  }

  return (
    <span
      ref={anchor}
      className="relative inline-flex"
      onMouseMove={show}
      onMouseLeave={hide}
      onFocus={() => {
        if (!keyboardFocus) return;
        if (anchor.current?.closest("[role='dialog']")) return;
        show();
      }}
      onBlur={hide}
    >
      <span aria-describedby={open ? id : undefined}>{children}</span>
      {open && typeof document !== "undefined"
        ? createPortal(
            <span
              id={id}
              role="tooltip"
              className="pointer-events-none fixed z-[80] -translate-y-1/2 whitespace-nowrap rounded-md border bg-surface px-2 py-1 text-xs text-foreground shadow-md"
              style={{ top: pos.top, left: pos.left }}
            >
              {label}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}
