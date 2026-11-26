import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LocalObjectStorage } from "./storage";

describe("local object storage", () => {
  it("deletes a stored object and ignores a missing one", async () => {
    const root = await mkdtemp(join(tmpdir(), "7chat-storage-"));
    const storage = new LocalObjectStorage(root);
    await storage.put("media/users/abc/avatar/native.webp", Buffer.from("webp"), "image/webp");
    expect(await readdir(join(root, "media/users/abc/avatar"))).toContain("native.webp");
    await storage.delete("media/users/abc/avatar/native.webp");
    await storage.delete("media/users/abc/avatar/missing.webp");
    expect(await readdir(join(root, "media/users/abc/avatar"))).not.toContain("native.webp");
    await expect(readFile(join(root, "media/users/abc/avatar/native.webp"))).rejects.toThrow();
  });
});
