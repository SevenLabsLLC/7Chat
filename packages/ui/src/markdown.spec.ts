import { describe, expect, it } from "vitest";
import { renderMarkdown } from "./markdown";

describe("renderMarkdown", () => {
  it("escapes raw HTML so it cannot execute", () => {
    const html = renderMarkdown('Hello <script>alert("x")</script> <img src=x onerror="alert(1)">');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;img");
  });

  it("renders a small markdown subset and rejects non-http links", () => {
    const html = renderMarkdown("**bold** and [site](https://example.com) and [bad](javascript:alert(1))");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain('href="https://example.com"');
    expect(html).not.toContain("javascript:");
    expect(html).toContain("bad");
  });

  it("keeps fenced code as text", () => {
    const html = renderMarkdown("```\n<script>nope</script>\n```");
    expect(html.startsWith("<pre><code>")).toBe(true);
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });
});
