import type { CommunitySummary } from "@7chat/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Folder, FolderPlus, Plus } from "lucide-react";
import { useEffect, useMemo, useState, type DragEvent, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Mark } from "@/components/brand/Mark";
import { UserControls } from "@/components/shell/UserControls";
import { ContextMenu, contextMenuFromEvent, contextMenuFromKeyboard, type ContextMenuItem } from "@/components/ui/context-menu";
import { Dialog, Field, FormError } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip } from "@/components/ui/tooltip";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { mediaUrl } from "@/lib/media";
import {
  createFolder,
  deleteFolder,
  folderIdFromKey,
  isFolderKey,
  moveCommunity,
  moveRailItem,
  readRailLayout,
  renameFolder,
  setFolderCollapsed,
  syncRailLayout,
  writeRailLayout,
  type RailLayout,
} from "@/lib/rail-layout";
import { useRealtime } from "@/lib/realtime";
import { useSession } from "@/stores/session";

export function CommunityRail() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setNavOpen = useSession((state) => state.setNavOpen);
  const sidebarCollapsed = useSession((state) => state.sidebarCollapsed);
  const { communityId } = useParams();
  const [open, setOpen] = useState(false);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [layout, setLayout] = useState<RailLayout>(() =>
    readRailLayout(typeof localStorage === "undefined" ? undefined : localStorage),
  );
  const [menu, setMenu] = useState<{ x: number; y: number; items: ContextMenuItem[]; label: string } | null>(null);
  const { socket } = useRealtime();
  const communities = useQuery({ queryKey: ["communities"], queryFn: () => api.communities() });
  const communityIds = communities.data?.communities.map((community) => community.id).join(" ") ?? "";
  const byId = useMemo(() => new Map((communities.data?.communities ?? []).map((community) => [community.id, community])), [communities.data]);

  useEffect(() => {
    if (!socket || communityIds.length === 0) return;
    for (const id of communityIds.split(" ")) {
      socket.emit("community:join", { communityId: id });
    }
  }, [socket, communityIds]);

  useEffect(() => {
    if (!communities.data) return;
    setLayout((current) => {
      const next = syncRailLayout(current, communities.data.communities.map((community) => community.id));
      writeRailLayout(typeof localStorage === "undefined" ? undefined : localStorage, next);
      return next;
    });
  }, [communities.data]);

  function save(next: RailLayout) {
    setLayout(next);
    writeRailLayout(typeof localStorage === "undefined" ? undefined : localStorage, next);
  }

  function go(path: string) {
    setNavOpen(false);
    navigate(path);
  }

  function communityButton(community: CommunitySummary) {
    const active = community.id === communityId;
    return (
      <Tooltip key={community.id} label={community.name}>
        <button
          type="button"
          draggable
          aria-label={community.name}
          aria-current={active ? "page" : undefined}
          onClick={() => go(`/c/${community.id}`)}
          onDragStart={(event) => {
            event.dataTransfer.setData("text/7chat-community", community.id);
            event.dataTransfer.effectAllowed = "move";
          }}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const dragged = event.dataTransfer.getData("text/7chat-community");
            if (dragged) save(moveCommunity(layout, dragged, { folderId: null, beforeKey: community.id }));
          }}
          onContextMenu={(event) => {
            const point = contextMenuFromEvent(event);
            setMenu({ ...point, label: community.name, items: communityMenu(community) });
          }}
          onKeyDown={(event) => {
            const point = contextMenuFromKeyboard(event);
            if (point) setMenu({ ...point, label: community.name, items: communityMenu(community) });
          }}
          className={`flex h-11 w-11 items-center justify-center overflow-hidden rounded-md border text-xs font-semibold ${
            active ? "border-accent bg-surface-2 text-accent" : "border-transparent bg-surface-2 text-foreground"
          }`}
        >
          {community.iconUrl ? (
            <img src={mediaUrl(community.iconUrl, 64)} alt="" className="h-full w-full object-cover" />
          ) : (
            community.name.slice(0, 2).toUpperCase()
          )}
        </button>
      </Tooltip>
    );
  }

  function communityMenu(community: CommunitySummary): ContextMenuItem[] {
    const folders = layout.folders;
    return [
      { id: "open", label: `Open ${community.name}`, onSelect: () => go(`/c/${community.id}`) },
      { id: "settings", label: "Community settings", onSelect: () => go(`/c/${community.id}/settings`) },
      { id: "new-folder", label: "New folder with this community", onSelect: () => save(createFolder(layout, community.name, [community.id])) },
      ...folders.map((folder) => ({
        id: `folder-${folder.id}`,
        label: `Move to ${folder.name}`,
        onSelect: () => save(moveCommunity(layout, community.id, { folderId: folder.id })),
      })),
      {
        id: "ungroup",
        label: "Remove from folder",
        disabled: !folders.some((folder) => folder.communityIds.includes(community.id)),
        onSelect: () => save(moveCommunity(layout, community.id, { folderId: null })),
      },
    ];
  }

  return (
    <nav aria-label="Communities" className="flex h-full w-[4.5rem] flex-col items-center gap-3 bg-surface py-4">
      <Tooltip label="Home">
        <button type="button" aria-label="Home" onClick={() => go("/")} className="flex h-11 w-11 items-center justify-center text-accent">
          <Mark className="h-9 w-9" />
        </button>
      </Tooltip>
      <div className="flex w-full flex-1 flex-col items-center gap-2 overflow-y-auto px-2">
        {communities.isLoading ? (
          <p role="status" className="px-1 text-center text-xs text-muted">
            Loading
          </p>
        ) : null}
        {communities.isError ? (
          <button type="button" className="px-1 text-center text-xs text-danger" onClick={() => void communities.refetch()}>
            Retry
          </button>
        ) : null}
        {communities.data && communities.data.communities.length === 0 ? (
          <p className="px-1 text-center text-xs text-muted">None yet</p>
        ) : null}
        {layout.order.map((key) => {
          if (isFolderKey(key)) {
            const folder = layout.folders.find((item) => item.id === folderIdFromKey(key));
            if (!folder) return null;
            return (
              <div key={key} className="flex w-full flex-col items-center gap-2">
                <Tooltip label={`${folder.name}, ${folder.communityIds.length} ${folder.communityIds.length === 1 ? "community" : "communities"}`}>
                  <button
                    type="button"
                    draggable
                    aria-label={`${folder.name} folder, ${folder.communityIds.length} communities`}
                    aria-expanded={!folder.collapsed}
                    onClick={() => save(setFolderCollapsed(layout, folder.id, !folder.collapsed))}
                    onDragStart={(event) => {
                      event.dataTransfer.setData("text/7chat-rail", key);
                      event.dataTransfer.effectAllowed = "move";
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event: DragEvent<HTMLButtonElement>) => {
                      event.preventDefault();
                      const community = event.dataTransfer.getData("text/7chat-community");
                      const rail = event.dataTransfer.getData("text/7chat-rail");
                      if (community) save(moveCommunity(layout, community, { folderId: folder.id }));
                      else if (rail) save(moveRailItem(layout, rail, key));
                    }}
                    onContextMenu={(event) => {
                      const point = contextMenuFromEvent(event);
                      setMenu({
                        ...point,
                        label: folder.name,
                        items: [
                          { id: "rename", label: "Rename folder", onSelect: () => setRenameId(folder.id) },
                          { id: "delete", label: "Delete folder", onSelect: () => save(deleteFolder(layout, folder.id)) },
                        ],
                      });
                    }}
                    className="relative flex h-11 w-11 items-center justify-center rounded-md border border-dashed bg-surface-2 text-foreground"
                  >
                    <Folder className="h-5 w-5" />
                    <span className="absolute -bottom-1 -right-1 rounded-full bg-accent px-1 text-[10px] font-semibold text-accent-foreground">
                      {folder.communityIds.length}
                    </span>
                  </button>
                </Tooltip>
                {folder.collapsed ? null : (
                  <div className="flex w-full flex-col items-center gap-2 border-l-2 border-accent/50 py-1">
                    {folder.communityIds.length === 0 ? (
                      <p className="px-1 text-center text-[10px] text-muted">Empty</p>
                    ) : (
                      folder.communityIds.flatMap((id) => {
                        const community = byId.get(id);
                        return community ? [communityButton(community)] : [];
                      })
                    )}
                  </div>
                )}
              </div>
            );
          }
          const community = byId.get(key);
          if (!community) return null;
          return (
            <div
              key={key}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                const rail = event.dataTransfer.getData("text/7chat-rail");
                if (rail) save(moveRailItem(layout, rail, key));
              }}
            >
              {communityButton(community)}
            </div>
          );
        })}
      </div>
      <Tooltip label="New folder">
        <button
          type="button"
          aria-label="New folder"
          onClick={() => setFolderName("")}
          className="flex h-11 w-11 items-center justify-center rounded-md border border-dashed text-muted hover:text-foreground"
        >
          <FolderPlus className="h-5 w-5" />
        </button>
      </Tooltip>
      <Tooltip label="Create community">
        <button
          type="button"
          aria-label="Create community"
          onClick={() => setOpen(true)}
          className="flex h-11 w-11 items-center justify-center rounded-md border border-dashed text-muted hover:text-foreground"
        >
          <Plus className="h-5 w-5" />
        </button>
      </Tooltip>
      {sidebarCollapsed ? (
        <div className="hidden w-full px-1 md:block">
          <UserControls compact />
        </div>
      ) : null}
      {open ? (
        <CreateCommunity
          onClose={() => setOpen(false)}
          onCreated={(id) => {
            setOpen(false);
            void queryClient.invalidateQueries({ queryKey: ["communities"] });
            go(`/c/${id}`);
          }}
        />
      ) : null}
      {folderName != null ? (
        <FolderDialog
          title="New folder"
          initial={folderName}
          onClose={() => setFolderName(null)}
          onSave={(name) => {
            save(createFolder(layout, name));
            setFolderName(null);
          }}
        />
      ) : null}
      {renameId ? (
        <FolderDialog
          title="Rename folder"
          initial={layout.folders.find((folder) => folder.id === renameId)?.name ?? ""}
          onClose={() => setRenameId(null)}
          onSave={(name) => {
            save(renameFolder(layout, renameId, name));
            setRenameId(null);
          }}
        />
      ) : null}
      {menu ? <ContextMenu x={menu.x} y={menu.y} label={menu.label} items={menu.items} onClose={() => setMenu(null)} /> : null}
    </nav>
  );
}

function FolderDialog({
  title,
  initial,
  onClose,
  onSave,
}: {
  title: string;
  initial: string;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(initial);
  return (
    <Dialog title={title} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSave(name);
        }}
      >
        <Field label="Name">
          <Input value={name} onChange={(event) => setName(event.target.value)} required maxLength={40} />
        </Field>
        <p className="mt-2 text-xs text-muted">Folders stay in this browser. They do not change who can open a community.</p>
        <Button className="mt-4" type="submit" disabled={name.trim().length === 0}>
          Save folder
        </Button>
      </form>
    </Dialog>
  );
}

function CreateCommunity({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [icon, setIcon] = useState<File | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (createdId) {
      onCreated(createdId);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const detail = await api.createCommunity({
        name,
        description,
        visibility,
      });
      if (icon) {
        try {
          await api.uploadCommunityIcon(detail.community.id, icon);
        } catch (caught) {
          setCreatedId(detail.community.id);
          setError(errorText(caught, "The community was created, but the icon was not saved."));
          setPending(false);
          return;
        }
      }
      onCreated(detail.community.id);
    } catch (caught) {
      setError(errorText(caught, "The community was not created."));
      setPending(false);
    }
  }

  return (
    <Dialog title="New community" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)}>
        <Field label="Name">
          <Input value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} />
        </Field>
        <Field label="Description">
          <Input value={description} onChange={(event) => setDescription(event.target.value)} maxLength={400} />
        </Field>
        <Field label="Visibility">
          <select
            value={visibility}
            onChange={(event) => setVisibility(event.target.value === "private" ? "private" : "public")}
            className="h-10 w-full rounded-md border bg-surface px-3 text-sm"
          >
            <option value="public">Public — listed for discovery</option>
            <option value="private">Private — invite only</option>
          </select>
        </Field>
        <Field label="Icon">
          <input
            className="block w-full text-sm"
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            aria-label="Community icon"
            onChange={(event) => setIcon(event.target.files?.[0] ?? null)}
          />
        </Field>
        <p className="mt-2 text-xs text-muted">PNG, JPEG, GIF, or WebP. Leave this blank to create the community without an icon.</p>
        <FormError message={error} />
        {createdId ? (
          <Button className="mt-4" type="button" onClick={() => onCreated(createdId)}>
            Open community
          </Button>
        ) : (
          <Button className="mt-4" type="submit" disabled={pending || name.trim().length === 0}>
            {pending ? "Creating…" : "Create community"}
          </Button>
        )}
      </form>
    </Dialog>
  );
}
