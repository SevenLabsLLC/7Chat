import { renderMarkdown } from "@7chat/ui";
import { useMemo } from "react";

export function MarkdownBody({ source }: { source: string }) {
  const html = useMemo(() => renderMarkdown(source), [source]);
  return <div className="message-body break-words text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: html }} />;
}
