import { describe, expect, it } from "vitest";
import { readDraft, writeDraft } from "@/lib/drafts";

function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}

describe("composer drafts", () => {
  it("keeps text and files for one conversation", () => {
    const storage = memory();
    writeDraft(
      "dm-1",
      {
        text: "hold this",
        files: [
          {
            id: "file-1",
            filename: "note.txt",
            contentType: "text/plain",
            sizeBytes: 4,
            scanStatus: "not_scanned",
            url: "/api/v1/attachments/file-1",
          },
        ],
        reply: { id: "msg-1", authorName: "Ada" },
      },
      storage,
    );
    expect(readDraft("dm-1", storage).text).toBe("hold this");
    expect(readDraft("dm-2", storage).text).toBe("");
    expect(readDraft("dm-1", storage).files[0]?.id).toBe("file-1");
    expect(readDraft("dm-1", storage).reply?.authorName).toBe("Ada");
  });

  it("drops a draft that is empty and ignores a broken record", () => {
    const storage = memory();
    writeDraft("dm-1", { text: "x", files: [], reply: null }, storage);
    writeDraft("dm-1", { text: "", files: [], reply: null }, storage);
    expect(readDraft("dm-1", storage).text).toBe("");
    storage.setItem("7chat-draft:dm-3", "{");
    expect(readDraft("dm-3", storage)).toEqual({ text: "", files: [], reply: null });
  });
});
