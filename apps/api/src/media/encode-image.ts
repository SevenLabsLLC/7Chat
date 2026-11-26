import sharp from "sharp";

export const SQUARE_PRESETS = [64, 128, 256, 512] as const;
export const BANNER_PRESETS = [480, 960, 1440] as const;
export const SQUARE_VARIANT_NAMES = [...SQUARE_PRESETS.map(String), "native"] as const;
export const BANNER_VARIANT_NAMES = [...BANNER_PRESETS.map(String), "native"] as const;

const BANNER_RATIO = 3;
const SQUARE_MAX = SQUARE_PRESETS[SQUARE_PRESETS.length - 1]!;
const BANNER_MAX = BANNER_PRESETS[BANNER_PRESETS.length - 1]!;

export type ImageShape = "square" | "banner";

export interface EncodedVariant {
  name: string;
  width: number;
  height: number;
  bytes: Buffer;
}

export class ImageEncodeError extends Error {
  constructor(message = "That image could not be read.") {
    super(message);
    this.name = "ImageEncodeError";
  }
}

/**
 * Re-encode a raster image to WebP.
 * Orientation is applied, then metadata (including location) is dropped.
 * Variants are never larger than the source, and never larger than the largest preset.
 * A GIF contributes its first frame only.
 */
export async function encodeProfileImage(input: Buffer, shape: ImageShape): Promise<EncodedVariant[]> {
  const oriented = await rasterize(input);
  const meta = await sharp(oriented).metadata();
  if (!meta.width || !meta.height) throw new ImageEncodeError();
  if (shape === "square") return encodeSquare(oriented, meta.width, meta.height);
  return encodeBanner(oriented, meta.width, meta.height);
}

export function variantNames(shape: ImageShape): readonly string[] {
  return shape === "banner" ? BANNER_VARIANT_NAMES : SQUARE_VARIANT_NAMES;
}

async function rasterize(input: Buffer): Promise<Buffer> {
  try {
    return await sharp(input, {
      failOn: "error",
      limitInputPixels: 20_000_000,
      pages: 1,
      animated: false,
    })
      .rotate()
      .toBuffer();
  } catch {
    throw new ImageEncodeError();
  }
}

async function encodeSquare(oriented: Buffer, width: number, height: number): Promise<EncodedVariant[]> {
  const side = Math.min(width, height);
  const cropped = await crop(oriented, {
    left: Math.floor((width - side) / 2),
    top: Math.floor((height - side) / 2),
    width: side,
    height: side,
  });
  const targets = squareTargets(side);
  const variants: EncodedVariant[] = [];
  for (const target of targets) {
    variants.push(await toWebp(cropped, target.size, target.size, target.name));
  }
  return variants;
}

async function encodeBanner(oriented: Buffer, width: number, height: number): Promise<EncodedVariant[]> {
  const frame = bannerFrame(width, height);
  const cropped = await crop(oriented, {
    left: Math.floor((width - frame.width) / 2),
    top: Math.floor((height - frame.height) / 2),
    width: frame.width,
    height: frame.height,
  });
  const variants: EncodedVariant[] = [];
  for (const target of bannerTargets(frame.width, frame.height)) {
    variants.push(await toWebp(cropped, target.width, target.height, target.name));
  }
  return variants;
}

function squareTargets(side: number): Array<{ name: string; size: number }> {
  const targets: Array<{ name: string; size: number }> = SQUARE_PRESETS.filter((size) => size <= side).map((size) => ({
    name: String(size),
    size,
  }));
  const cap = Math.min(side, SQUARE_MAX);
  if (!targets.some((item) => item.size === cap)) targets.push({ name: "native", size: cap });
  return targets;
}

function bannerFrame(srcW: number, srcH: number): { width: number; height: number } {
  let width = srcW;
  let height = Math.max(1, Math.round(width / BANNER_RATIO));
  if (height > srcH) {
    height = srcH;
    width = Math.max(1, Math.min(srcW, height * BANNER_RATIO));
  }
  return { width: Math.min(width, srcW), height: Math.min(height, srcH) };
}

function bannerTargets(frameW: number, frameH: number): Array<{ name: string; width: number; height: number }> {
  const targets: Array<{ name: string; width: number; height: number }> = [];
  for (const width of BANNER_PRESETS) {
    const height = Math.max(1, Math.round(width / BANNER_RATIO));
    if (width <= frameW && height <= frameH) targets.push({ name: String(width), width, height });
  }
  const capW = Math.min(frameW, BANNER_MAX);
  if (!targets.some((item) => item.width === capW)) {
    const height = Math.max(1, Math.min(frameH, Math.round(capW / BANNER_RATIO)));
    targets.push({ name: "native", width: capW, height });
  }
  if (targets.length === 0) targets.push({ name: "native", width: frameW, height: frameH });
  return targets;
}

async function crop(
  input: Buffer,
  region: { left: number; top: number; width: number; height: number },
): Promise<Buffer> {
  try {
    return await sharp(input).extract(region).toBuffer();
  } catch {
    throw new ImageEncodeError();
  }
}

async function toWebp(source: Buffer, width: number, height: number, name: string): Promise<EncodedVariant> {
  try {
    const bytes = await sharp(source)
      .resize(width, height, { fit: "cover", position: "centre", withoutEnlargement: true })
      .webp({ quality: 80, effort: 4 })
      .toBuffer();
    const meta = await sharp(bytes).metadata();
    if (meta.format !== "webp" || !meta.width || !meta.height) throw new ImageEncodeError();
    if (meta.width > width || meta.height > height) throw new ImageEncodeError("The image could not be resized.");
    if (bytes.length === 0) throw new ImageEncodeError();
    return { name, width: meta.width, height: meta.height, bytes };
  } catch (error) {
    if (error instanceof ImageEncodeError) throw error;
    throw new ImageEncodeError();
  }
}
