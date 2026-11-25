import { describe, expect, it } from "vitest";
import { detectAttachmentType, sanitizeFilename } from "./file-types";

describe("attachment types", () => {
  it("accepts a plain text file and rejects a mismatched type", () => {
    const text = Buffer.from("hello from 7chat");
    expect(detectAttachmentType(text, "text/plain", "note.txt")).toBe("text/plain");
    expect(detectAttachmentType(text, "image/png", "note.png")).toBeNull();
    expect(detectAttachmentType(Buffer.from("%PDF-1.4"), "application/pdf", "a.pdf")).toBe("application/pdf");
    expect(detectAttachmentType(Buffer.from("<html></html>"), "text/html", "page.html")).toBeNull();
  });

  it("drops path segments from the stored filename", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFilename("my file.txt")).toBe("my file.txt");
  });
});
