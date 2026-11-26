import { describe, expect, it } from "vitest";
import { attachmentUploadName } from "@/lib/files";

describe("attachment upload names", () => {
  it("keeps a matching name and renames a paste", () => {
    expect(attachmentUploadName({ name: "photo.jpeg", type: "image/jpeg" })).toBe("photo.jpeg");
    expect(attachmentUploadName({ name: "image.png", type: "image/png" })).toBe("image.png");
    expect(attachmentUploadName({ name: "blob", type: "image/png" })).toBe("upload.png");
    expect(attachmentUploadName({ name: "notes.txt", type: "text/plain" })).toBe("notes.txt");
  });

  it("refuses a type the API does not accept", () => {
    expect(attachmentUploadName({ name: "app.exe", type: "application/octet-stream" })).toBeNull();
    expect(attachmentUploadName({ name: "clip.png", type: "" })).toBeNull();
  });
});
