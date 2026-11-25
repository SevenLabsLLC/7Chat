const ALLOWED = [
  { contentType: "image/jpeg", extensions: ["jpg", "jpeg"], magic: (bytes: Buffer) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  { contentType: "image/png", extensions: ["png"], magic: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { contentType: "image/gif", extensions: ["gif"], magic: (bytes: Buffer) => bytes.subarray(0, 6).toString("ascii") === "GIF87a" || bytes.subarray(0, 6).toString("ascii") === "GIF89a" },
  {
    contentType: "image/webp",
    extensions: ["webp"],
    magic: (bytes: Buffer) => bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP",
  },
  { contentType: "application/pdf", extensions: ["pdf"], magic: (bytes: Buffer) => bytes.subarray(0, 5).toString("ascii") === "%PDF-" },
  {
    contentType: "text/plain",
    extensions: ["txt"],
    magic: (bytes: Buffer) => !bytes.includes(0),
  },
] as const;

export function sanitizeFilename(name: string): string {
  const base = name.replace(/\\/g, "/").split("/").pop() ?? "file";
  const cleaned = base.replace(/[^\w.\- ()]+/g, "_").replace(/^\.+/, "").slice(0, 120);
  return cleaned.length > 0 ? cleaned : "file";
}

export function extensionOf(filename: string): string {
  const parts = filename.toLowerCase().split(".");
  return parts.length > 1 ? (parts.pop() ?? "") : "";
}

/** Returns the canonical content type, or null when the declaration, extension, and bytes disagree. */
export function detectAttachmentType(bytes: Buffer, declared: string, filename: string): string | null {
  const contentType = declared.split(";")[0]?.trim().toLowerCase() ?? "";
  const extension = extensionOf(sanitizeFilename(filename));
  const match = ALLOWED.find((item) => item.contentType === contentType);
  if (!match) return null;
  if (!(match.extensions as readonly string[]).includes(extension)) return null;
  if (!match.magic(bytes)) return null;
  return match.contentType;
}

export function isInlineType(contentType: string): boolean {
  return contentType.startsWith("image/");
}
