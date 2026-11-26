import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { encodeProfileImage } from "./encode-image";

describe("encodeProfileImage", () => {
  it("does not enlarge a small source and drops a gps marker", async () => {
    const tiny = await sharp({
      create: { width: 20, height: 30, channels: 3, background: { r: 180, g: 20, b: 20 } },
    })
      .png()
      .toBuffer();
    const square = await encodeProfileImage(tiny, "square");
    expect(square.map((item) => item.name)).toEqual(["native"]);
    expect(square[0]?.width).toBeLessThanOrEqual(20);
    expect(square[0]?.height).toBeLessThanOrEqual(20);
    const meta = await sharp(square[0]!.bytes).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();

    const jpeg = await jpegWithGps();
    expect(jpeg.includes(Buffer.from("GPSLatitude"))).toBe(true);
    const banner = await encodeProfileImage(jpeg, "banner");
    for (const variant of banner) {
      expect(variant.width).toBeLessThanOrEqual(32);
      expect(variant.height).toBeLessThanOrEqual(24);
      expect(variant.bytes.includes(Buffer.from("GPSLatitude"))).toBe(false);
      expect(variant.bytes.includes(Buffer.from("GPSLongitude"))).toBe(false);
      expect((await sharp(variant.bytes).metadata()).format).toBe("webp");
    }
  });

  it("caps a large square image at 512 and keeps the smaller presets", async () => {
    const large = await sharp({
      create: { width: 800, height: 600, channels: 3, background: { r: 10, g: 20, b: 30 } },
    })
      .png()
      .toBuffer();
    const variants = await encodeProfileImage(large, "square");
    const widths = variants.map((item) => item.width);
    expect(widths.every((width) => width <= 512)).toBe(true);
    expect(variants.map((item) => item.name)).toEqual(["64", "128", "256", "512"]);
    expect(Math.max(...widths)).toBe(512);
  });

  it("re-encodes a gif to webp", async () => {
    const gif = await sharp({
      create: { width: 16, height: 16, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .gif()
      .toBuffer();
    const variants = await encodeProfileImage(gif, "square");
    expect(variants).toHaveLength(1);
    expect(variants[0]?.width).toBeLessThanOrEqual(16);
    expect((await sharp(variants[0]!.bytes).metadata()).format).toBe("webp");
  });
});

async function jpegWithGps(): Promise<Buffer> {
  const jpeg = await sharp({
    create: { width: 32, height: 24, channels: 3, background: { r: 12, g: 34, b: 56 } },
  })
    .jpeg()
    .toBuffer();
  const payload = Buffer.from("Exif\0\0GPSLatitude\0GPSLongitude", "ascii");
  const segment = Buffer.alloc(4 + payload.length);
  segment[0] = 0xff;
  segment[1] = 0xe1;
  segment.writeUInt16BE(payload.length + 2, 2);
  payload.copy(segment, 4);
  return Buffer.concat([jpeg.subarray(0, 2), segment, jpeg.subarray(2)]);
}
