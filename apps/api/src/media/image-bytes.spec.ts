import { describe, expect, it } from "vitest";
import { inspectImage } from "./image-bytes";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);

describe("inspectImage", () => {
  it("accepts a png signature and rejects svg and html", () => {
    expect(inspectImage(PNG, "image/png")).toEqual({ ok: true, format: "png" });
    expect(inspectImage(Buffer.from("<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>"), "image/svg+xml").ok).toBe(false);
    expect(inspectImage(Buffer.from("<!DOCTYPE html><html></html>"), "text/html")).toEqual({ ok: false, reason: "markup" });
    expect(inspectImage(Buffer.from("not an image"), "image/png")).toEqual({ ok: false, reason: "signature" });
    expect(inspectImage(PNG, "image/svg+xml")).toEqual({ ok: false, reason: "markup" });
  });
});
