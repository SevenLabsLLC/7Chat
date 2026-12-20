export const RAIL_LAYOUT_KEY = "7chat-rail-layout";

export interface RailFolder {
  id: string;
  name: string;
  communityIds: string[];
  collapsed: boolean;
}

export interface RailLayout {
  order: string[];
  folders: RailFolder[];
}

const FOLDER_PREFIX = "folder:";

export function folderKey(id: string): string {
  return `${FOLDER_PREFIX}${id}`;
}

export function isFolderKey(key: string): boolean {
  return key.startsWith(FOLDER_PREFIX);
}

export function folderIdFromKey(key: string): string | null {
  return isFolderKey(key) ? key.slice(FOLDER_PREFIX.length) : null;
}

export function emptyRailLayout(): RailLayout {
  return { order: [], folders: [] };
}

export function readRailLayout(storage: Pick<Storage, "getItem"> | undefined): RailLayout {
  if (!storage) return emptyRailLayout();
  try {
    return parseRailLayout(storage.getItem(RAIL_LAYOUT_KEY));
  } catch {
    return emptyRailLayout();
  }
}

export function writeRailLayout(storage: Pick<Storage, "setItem"> | undefined, layout: RailLayout): void {
  if (!storage) return;
  try {
    storage.setItem(RAIL_LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    // Quota and private mode keep the layout for this view only.
  }
}

export function parseRailLayout(raw: string | null): RailLayout {
  if (!raw) return emptyRailLayout();
  try {
    const value = JSON.parse(raw) as Partial<RailLayout>;
    const folders = Array.isArray(value.folders)
      ? value.folders.flatMap((folder) => {
          if (!folder || typeof folder !== "object") return [];
          const id = typeof folder.id === "string" ? folder.id : "";
          const name = typeof folder.name === "string" ? folder.name.trim().slice(0, 40) : "";
          if (!id || !name) return [];
          const communityIds = Array.isArray(folder.communityIds)
            ? folder.communityIds.filter((item): item is string => typeof item === "string")
            : [];
          return [{ id, name, communityIds, collapsed: folder.collapsed === true }];
        })
      : [];
    const order = Array.isArray(value.order) ? value.order.filter((item): item is string => typeof item === "string") : [];
    return { order, folders };
  } catch {
    return emptyRailLayout();
  }
}

/** Drop unknown ids and append communities the saved layout has not seen. */
export function syncRailLayout(layout: RailLayout, communityIds: string[]): RailLayout {
  const known = new Set(communityIds);
  const folders = layout.folders.map((folder) => ({
    ...folder,
    communityIds: unique(folder.communityIds.filter((id) => known.has(id))),
  }));
  const inFolder = new Set(folders.flatMap((folder) => folder.communityIds));
  const folderIds = new Set(folders.map((folder) => folder.id));
  const order: string[] = [];
  for (const key of layout.order) {
    if (isFolderKey(key)) {
      const id = folderIdFromKey(key);
      if (id && folderIds.has(id) && !order.includes(key)) order.push(key);
      continue;
    }
    if (known.has(key) && !inFolder.has(key) && !order.includes(key)) order.push(key);
  }
  for (const folder of folders) {
    const key = folderKey(folder.id);
    if (!order.includes(key)) order.push(key);
  }
  for (const id of communityIds) {
    if (!inFolder.has(id) && !order.includes(id)) order.push(id);
  }
  return { order, folders };
}

export function createFolder(layout: RailLayout, name: string, communityIds: string[] = []): RailLayout {
  const trimmed = name.trim().slice(0, 40);
  if (!trimmed) return layout;
  const id = `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const nextIds = unique(communityIds);
  const folders = [...layout.folders, { id, name: trimmed, communityIds: nextIds, collapsed: false }];
  const order = layout.order.filter((key) => !nextIds.includes(key));
  const insertAt = nextIds.length > 0 ? Math.max(0, layout.order.findIndex((key) => nextIds.includes(key))) : order.length;
  order.splice(Math.min(insertAt, order.length), 0, folderKey(id));
  return syncRailLayout({ order, folders }, collectCommunityIds(layout, nextIds));
}

export function renameFolder(layout: RailLayout, folderId: string, name: string): RailLayout {
  const trimmed = name.trim().slice(0, 40);
  if (!trimmed) return layout;
  return {
    ...layout,
    folders: layout.folders.map((folder) => (folder.id === folderId ? { ...folder, name: trimmed } : folder)),
  };
}

export function deleteFolder(layout: RailLayout, folderId: string): RailLayout {
  const folder = layout.folders.find((item) => item.id === folderId);
  if (!folder) return layout;
  const folders = layout.folders.filter((item) => item.id !== folderId);
  const order = layout.order.flatMap((key) => (key === folderKey(folderId) ? folder.communityIds : [key]));
  return syncRailLayout({ order, folders }, collectCommunityIds({ ...layout, folders, order }));
}

export function setFolderCollapsed(layout: RailLayout, folderId: string, collapsed: boolean): RailLayout {
  return {
    ...layout,
    folders: layout.folders.map((folder) => (folder.id === folderId ? { ...folder, collapsed } : folder)),
  };
}

export function moveCommunity(layout: RailLayout, communityId: string, target: { folderId: string | null; beforeKey?: string | null }): RailLayout {
  const without = removeCommunity(layout, communityId);
  if (target.folderId) {
    const folders = without.folders.map((folder) =>
      folder.id === target.folderId ? { ...folder, communityIds: unique([...folder.communityIds, communityId]) } : folder,
    );
    return syncRailLayout({ ...without, folders }, collectCommunityIds({ ...without, folders }));
  }
  const order = [...without.order];
  const before = target.beforeKey ? order.indexOf(target.beforeKey) : -1;
  if (before >= 0) order.splice(before, 0, communityId);
  else order.push(communityId);
  return syncRailLayout({ ...without, order }, collectCommunityIds({ ...without, order: [...order, communityId] }));
}

export function moveRailItem(layout: RailLayout, key: string, beforeKey: string | null): RailLayout {
  if (key === beforeKey) return layout;
  const order = layout.order.filter((item) => item !== key);
  if (beforeKey) {
    const index = order.indexOf(beforeKey);
    if (index >= 0) order.splice(index, 0, key);
    else order.push(key);
  } else {
    order.push(key);
  }
  return { ...layout, order };
}

function removeCommunity(layout: RailLayout, communityId: string): RailLayout {
  return {
    order: layout.order.filter((key) => key !== communityId),
    folders: layout.folders.map((folder) => ({
      ...folder,
      communityIds: folder.communityIds.filter((id) => id !== communityId),
    })),
  };
}

function collectCommunityIds(layout: RailLayout, extra: string[] = []): string[] {
  return unique([
    ...layout.order.filter((key) => !isFolderKey(key)),
    ...layout.folders.flatMap((folder) => folder.communityIds),
    ...extra,
  ]);
}

function unique(ids: string[]): string[] {
  return [...new Set(ids)];
}
