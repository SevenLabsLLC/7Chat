import { describe, expect, it } from "vitest";
import { readForumDraft, writeForumDraft } from "./forum-drafts";

function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (id: string) => values.get(id) ?? null,
    setItem: (id: string, value: string) => {
      values.set(id, value);
    },
    removeItem: (id: string) => {
      values.delete(id);
    },
  };
}

describe("forum drafts", () => {
  it("keeps a title and body until the draft is empty", () => {
    const storage = memory();
    writeForumDraft("forum-1", { title: "Hello", body: "World" }, storage);
    expect(readForumDraft("forum-1", storage)).toEqual({ title: "Hello", body: "World" });
    writeForumDraft("forum-1", { title: "  ", body: "" }, storage);
    expect(readForumDraft("forum-1", storage)).toEqual({ title: "", body: "" });
  });
});
