import { brandMark } from "@7chat/ui";

export function Mark({ className, title = "7Chat" }: { className?: string; title?: string }) {
  return (
    <svg className={className} viewBox={brandMark.viewBox} role="img" aria-label={title}>
      <path fill="currentColor" d={brandMark.heptagon} />
      <path
        d={brandMark.seven}
        fill="none"
        stroke="hsl(var(--background))"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
