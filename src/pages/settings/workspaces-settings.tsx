import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { useWorkspace } from "@/context/workspace";
import {
  useAddWorkspace,
  useManagedWorkspaces,
  useRemoveWorkspace,
  useRenameWorkspace,
  useReorderWorkspaces,
} from "@/hooks/use-workspaces";
import { apiErrorMessage } from "@/lib/api";
import type { ManagedWorkspace, WorkspaceCounts } from "@/types";

const COUNT_WORDS: Record<keyof WorkspaceCounts, [string, string]> = {
  leads: ["lead", "leads"],
  courses: ["course", "courses"],
  batches: ["batch", "batches"],
  students: ["student", "students"],
  teams_licences: ["Teams licence", "Teams licences"],
  call_minutes: ["call-minutes entry", "call-minutes entries"],
};

const plural = (n: number, [one, many]: [string, string]) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** "12 leads · 3 courses · 5 people" */
function summary(ws: ManagedWorkspace) {
  const parts = (Object.keys(COUNT_WORDS) as (keyof WorkspaceCounts)[])
    .filter((k) => ws.counts[k])
    .map((k) => plural(ws.counts[k] as number, COUNT_WORDS[k]));
  if (!parts.length) parts.push("Empty");
  parts.push(plural(ws.users_count, ["person", "people"]));
  return parts.join(" · ");
}

const NO_COPY = "none";

/** Settings › Workspaces: add, rename, reorder and delete workspaces (admins). */
export function WorkspacesSettingsPanel() {
  const query = useManagedWorkspaces();
  const { workspace: open } = useWorkspace();
  const reorder = useReorderWorkspaces();
  const remove = useRemoveWorkspace();
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<ManagedWorkspace | null>(null);
  const [deleting, setDeleting] = useState<ManagedWorkspace | null>(null);

  if (query.isLoading) {
    return (
      <Card>
        <CardContent className="space-y-3 py-6">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </CardContent>
      </Card>
    );
  }
  if (query.isError || !query.data) {
    return (
      <ErrorState
        description={apiErrorMessage(query.error, "Couldn't load the workspaces.")}
        onRetry={() => void query.refetch()}
      />
    );
  }
  const list = query.data;

  function move(index: number, by: -1 | 1) {
    const ids = list.map((w) => w.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    reorder.mutate(ids);
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
        <CardTitle>Workspaces</CardTitle>
        <Button size="sm" variant="brand" onClick={() => setAdding(true)}>
          <Plus /> Add workspace
        </Button>
      </CardHeader>
      <CardContent className="divide-y p-0">
        {list.map((ws, i) => {
          const canDelete = !ws.blocked_reason && ws.id !== open?.id;
          return (
            <div key={ws.id} className="flex items-center gap-3 px-6 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  <span className="truncate">{ws.name}</span>
                  {ws.is_default && <Badge variant="outline">Default</Badge>}
                  {ws.id === open?.id && <Badge variant="brand">Open</Badge>}
                </p>
                <p className="text-muted-foreground truncate text-xs">{summary(ws)}</p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  title="Move up"
                  aria-label={`Move ${ws.name} up`}
                  disabled={i === 0 || reorder.isPending}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  title="Move down"
                  aria-label={`Move ${ws.name} down`}
                  disabled={i === list.length - 1 || reorder.isPending}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  title="Rename"
                  aria-label={`Rename ${ws.name}`}
                  onClick={() => setRenaming(ws)}
                >
                  <Pencil />
                </Button>
                {canDelete && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:text-destructive size-8"
                    title="Delete"
                    aria-label={`Delete ${ws.name}`}
                    onClick={() => setDeleting(ws)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </CardContent>

      <AddWorkspaceDialog open={adding} onClose={() => setAdding(false)} workspaces={list} />
      <RenameWorkspaceDialog workspace={renaming} onClose={() => setRenaming(null)} />

      <AlertDialog open={deleting != null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Its statuses, sources, campaigns, priorities, tags and settings are deleted too. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              onClick={() => {
                if (deleting) remove.mutate(deleting.id);
                setDeleting(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function AddWorkspaceDialog({
  open,
  onClose,
  workspaces,
}: {
  open: boolean;
  onClose: () => void;
  workspaces: ManagedWorkspace[];
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
        {/* Mounted per opening, so it starts blank each time. */}
        {open && <AddWorkspaceForm workspaces={workspaces} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function AddWorkspaceForm({ workspaces, onClose }: { workspaces: ManagedWorkspace[]; onClose: () => void }) {
  const add = useAddWorkspace();
  const [name, setName] = useState("");
  const fallback = workspaces.find((w) => w.is_default) ?? workspaces[0];
  const [copyFrom, setCopyFrom] = useState(fallback ? String(fallback.id) : NO_COPY);

  function save() {
    if (!name.trim()) return;
    add.mutate(
      { name: name.trim(), copy_from: copyFrom === NO_COPY ? null : Number(copyFrom) },
      { onSuccess: onClose },
    );
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <DialogHeader>
        <DialogTitle>Add workspace</DialogTitle>
      </DialogHeader>
      <div className="grid gap-2">
        <Label htmlFor="workspace-name" required>
          Name
        </Label>
        <Input
          id="workspace-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Corporate training"
          autoFocus
        />
      </div>
      <div className="grid gap-2">
        <Label>Copy setup from</Label>
        <Select value={copyFrom} onValueChange={setCopyFrom}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {workspaces.map((w) => (
              <SelectItem key={w.id} value={String(w.id)}>
                {w.name}
              </SelectItem>
            ))}
            <SelectItem value={NO_COPY}>Don't copy</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={add.isPending}>
          Cancel
        </Button>
        <Button type="submit" variant="brand" loading={add.isPending} disabled={!name.trim() || add.isPending}>
          Add workspace
        </Button>
      </DialogFooter>
    </form>
  );
}

function RenameWorkspaceDialog({ workspace, onClose }: { workspace: ManagedWorkspace | null; onClose: () => void }) {
  return (
    <Dialog open={workspace != null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
        {workspace && <RenameWorkspaceForm key={workspace.id} workspace={workspace} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function RenameWorkspaceForm({ workspace, onClose }: { workspace: ManagedWorkspace; onClose: () => void }) {
  const rename = useRenameWorkspace();
  const [name, setName] = useState(workspace.name);
  const changed = name.trim() && name.trim() !== workspace.name;

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (changed) rename.mutate({ id: workspace.id, name: name.trim() }, { onSuccess: onClose });
      }}
    >
      <DialogHeader>
        <DialogTitle>Rename workspace</DialogTitle>
      </DialogHeader>
      <div className="grid gap-2">
        <Label htmlFor="workspace-rename" required>
          Name
        </Label>
        <Input id="workspace-rename" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={rename.isPending}>
          Cancel
        </Button>
        <Button type="submit" variant="brand" loading={rename.isPending} disabled={!changed || rename.isPending}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
