const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export type RasterFormat = "jpeg" | "png" | "gif" | "webp";

export type ImageInspection =
  | { ok: true; format: RasterFormat }
  | { ok: false; reason: "markup" | "signature" };

/** Accept jpeg, png, gif, and webp by signature. SVG and HTML are refused before any decoder runs. */
export function inspectImage(bytes: Buffer, declared: string): ImageInspection {
  const contentType = declared.split(";")[0]?.trim().toLowerCase() ?? "";
  if (
    contentType === "image/svg+xml" ||
    contentType === "image/svg" ||
    contentType === "text/html" ||
    contentType === "application/xhtml+xml"
  ) {
    return { ok: false, reason: "markup" };
  }
  if (looksLikeMarkup(bytes)) return { ok: false, reason: "markup" };
  const format = signatureOf(bytes);
  if (!format) return { ok: false, reason: "signature" };
  return { ok: true, format };
}

export function signatureOf(bytes: Buffer): RasterFormat | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= PNG.length && bytes.subarray(0, PNG.length).equals(PNG)) return "png";
  if (bytes.length >= 6) {
    const gif = bytes.subarray(0, 6).toString("ascii");
    if (gif === "GIF87a" || gif === "GIF89a") return "gif";
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

function looksLikeMarkup(bytes: Buffer): boolean {
  const sample = bytes.subarray(0, 512);
  const utf16 = decodeUtf16(sample);
  if (utf16 && startsWithMarkup(utf16)) return true;
  const text = sample.toString("latin1").replace(/^\uFEFF/, "");
  return startsWithMarkup(text);
}

function decodeUtf16(bytes: Buffer): string | null {
  if (bytes.length < 4) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2).toString("utf16le");
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    const swapped = Buffer.alloc(bytes.length - 2);
    for (let index = 2; index + 1 < bytes.length; index += 2) {
      swapped[index - 2] = bytes[index + 1]!;
      swapped[index - 1] = bytes[index]!;
    }
    return swapped.toString("utf16le");
  }
  return null;
}

function startsWithMarkup(value: string): boolean {
  const head = value.trimStart().slice(0, 64).toLowerCase();
  return (
    head.startsWith("<!doctype") ||
    head.startsWith("<html") ||
    head.startsWith("<svg") ||
    head.startsWith("<?xml") ||
    head.startsWith("<script") ||
    head.startsWith("<head") ||
    head.startsWith("<body")
  );
}
