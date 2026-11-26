import { useEffect, useRef } from "react";

function focusables(node: HTMLElement): HTMLElement[] {
  return Array.from(
    node.querySelectorAll<HTMLElement>(
      "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
    ),
  ).filter((element) => element.tabIndex !== -1 && element.getClientRects().length > 0);
}

const layers: Array<() => void> = [];

/** Move focus into a dialog or drawer, trap Tab, close on Escape, and restore focus on close. */
export function useLayer<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const node = ref.current;
    const previously = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const close = () => onCloseRef.current();
    layers.push(close);
    const initial = node ? focusables(node) : [];
    const field = initial.find((element) => element.matches("input, textarea, select"));
    (field ?? initial[0] ?? node)?.focus();

    function onKey(event: KeyboardEvent) {
      if (layers[layers.length - 1] !== close) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
        return;
      }
      if (event.key !== "Tab" || !node) return;
      const items = focusables(node);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !node.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const index = layers.lastIndexOf(close);
      if (index >= 0) layers.splice(index, 1);
      previously?.focus();
    };
  }, [open]);

  return ref;
}
