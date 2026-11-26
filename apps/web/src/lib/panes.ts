export function clampPane(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function readPane(key: string, min: number, max: number, fallback: number): number {
  try {
    return clampPane(Number(localStorage.getItem(key)), min, max, fallback);
  } catch {
    return fallback;
  }
}

export function writePane(key: string, value: number) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignore quota and private-mode failures. The width still applies for this view.
  }
}
