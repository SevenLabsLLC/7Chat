import { describe, expect, it } from "vitest";
import {
  createFolder,
  deleteFolder,
  folderKey,
  moveCommunity,
  moveRailItem,
  parseRailLayout,
  syncRailLayout,
} from "@/lib/rail-layout";

describe("rail layout", () => {
  it("ignores a broken saved value", () => {
    expect(parseRailLayout("{")).toEqual({ order: [], folders: [] });
    expect(parseRailLayout(null)).toEqual({ order: [], folders: [] });
  });

  it("keeps known communities and appends new ones", () => {
    const synced = syncRailLayout(
      { order: ["gone", "b", "a"], folders: [{ id: "f1", name: "Work", communityIds: ["c", "gone"], collapsed: false }] },
      ["a", "b", "c", "d"],
    );
    expect(synced.folders[0]?.communityIds).toEqual(["c"]);
    expect(synced.order).toEqual(["b", "a", folderKey("f1"), "d"]);
  });

  it("moves a community into a folder and back onto the rail", () => {
    const start = syncRailLayout({ order: ["a", "b"], folders: [] }, ["a", "b"]);
    const withFolder = createFolder(start, "Work", ["a"]);
    const folderId = withFolder.folders[0]?.id ?? "";
    expect(withFolder.folders[0]?.communityIds).toEqual(["a"]);
    expect(withFolder.order.includes("a")).toBe(false);
    const moved = moveCommunity(withFolder, "b", { folderId });
    expect(moved.folders[0]?.communityIds).toEqual(["a", "b"]);
    const released = moveCommunity(moved, "a", { folderId: null });
    expect(released.folders[0]?.communityIds).toEqual(["b"]);
    expect(released.order.includes("a")).toBe(true);
  });

  it("reorders rail items and deletes a folder without dropping communities", () => {
    const layout = createFolder(syncRailLayout({ order: ["a", "b"], folders: [] }, ["a", "b"]), "Ops", ["b"]);
    const folderId = layout.folders[0]?.id ?? "";
    const reordered = moveRailItem(layout, "a", folderKey(folderId));
    expect(reordered.order[0]).toBe("a");
    const deleted = deleteFolder(reordered, folderId);
    expect(deleted.folders).toEqual([]);
    expect(deleted.order).toContain("b");
    expect(deleted.order).toContain("a");
  });
});
