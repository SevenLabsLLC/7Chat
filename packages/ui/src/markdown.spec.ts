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

  it("highlights a mention and leaves code, links, and emails alone", () => {
    const html = renderMarkdown("hi **@Ada** and `@Ada` and user@ada.com");
    expect(html).toContain('<strong><span class="mention">@Ada</span></strong>');
    expect(html).toContain("<code>@Ada</code>");
    expect(html).not.toContain('<span class="mention">@Ada</span></code>');
    expect(html).not.toContain("mention\">@ada");
    const fenced = renderMarkdown("```\n@Ada\n```");
    expect(fenced).not.toContain("mention");
    expect(renderMarkdown("see @ab")).not.toContain("mention");
  });
});
