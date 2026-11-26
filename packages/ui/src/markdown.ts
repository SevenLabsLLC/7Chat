const ESCAPE: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPE[char] ?? char);
}

function unescapeHtml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

/**
 * Render a stored markdown source to HTML.
 * Raw HTML in the source is escaped before any tags are added, so a message
 * cannot execute markup that the author typed.
 */
export function renderMarkdown(source: string): string {
  const fences: string[] = [];
  const withoutFences = source.replace(/```([\s\S]*?)```/g, (_match, code: string) => {
    const inner = escapeHtml(String(code).replace(/^\n/, "").replace(/\n$/, ""));
    fences.push(`<pre><code>${inner}</code></pre>`);
    return `\u0000FENCE${fences.length - 1}\u0000`;
  });

  let html = escapeHtml(withoutFences);
  html = html.replace(/`([^`\n]+)`/g, (_match, code: string) => `<code>${code}</code>`);
  html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label: string, href: string) => {
    const url = unescapeHtml(href);
    if (!/^https?:\/\//i.test(url)) return String(label);
    return `<a href="${escapeHtml(url)}" rel="noopener noreferrer" target="_blank">${label}</a>`;
  });
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  html = html.replace(/^&gt; (.+)$/gm, "<blockquote>$1</blockquote>");
  html = html.replace(/\n/g, "<br>");
  html = html.replace(/\u0000FENCE(\d+)\u0000/g, (_match, index: string) => fences[Number(index)] ?? "");
  return highlightMentions(html);
}

/**
 * Same username grammar as the API mention parser: @, a letter, then 2–31
 * letters, numbers, or underscores. Text inside code, pre, and links is left
 * as written. The name is already escaped, so the span cannot carry markup.
 */
function highlightMentions(html: string): string {
  const skip = new Set(["code", "pre", "a"]);
  let skipping = 0;
  return html
    .split(/(<[^>]+>)/g)
    .map((part) => {
      if (part.startsWith("<")) {
        const close = /^<\/([a-z0-9]+)/i.exec(part);
        const open = /^<([a-z0-9]+)/i.exec(part);
        if (close?.[1] && skip.has(close[1].toLowerCase())) skipping = Math.max(0, skipping - 1);
        else if (open?.[1] && skip.has(open[1].toLowerCase()) && !part.endsWith("/>")) skipping += 1;
        return part;
      }
      if (skipping > 0 || part.length === 0) return part;
      return part.replace(
        /(^|[^A-Za-z0-9_])@([A-Za-z][A-Za-z0-9_]{2,31})/g,
        '$1<span class="mention">@$2</span>',
      );
    })
    .join("");
}
