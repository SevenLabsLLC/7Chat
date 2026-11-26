const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "text/plain": "txt",
};

/** A filename the attachment route will accept, or null when the type is not one of the allowed types. */
export function attachmentUploadName(file: Pick<File, "name" | "type">): string | null {
  const type = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  const extension = EXTENSIONS[type];
  if (!extension) return null;
  const base = file.name.replace(/\\/g, "/").split("/").pop()?.trim() ?? "";
  const lower = base.toLowerCase();
  const matches = extension === "jpg" ? lower.endsWith(".jpg") || lower.endsWith(".jpeg") : lower.endsWith(`.${extension}`);
  if (matches && base.length > 0 && base.length <= 120 && !base.startsWith(".")) return base;
  return `upload.${extension}`;
}
