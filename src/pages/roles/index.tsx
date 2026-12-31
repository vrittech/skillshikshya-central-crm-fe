import axios from "axios";
import { Lock, MoreHorizontal, Plus, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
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
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/context/auth";
import {
  useCreateGroup,
  useDeleteGroup,
  useGroups,
  useGroupedRights,
  useUpdateGroup,
} from "@/hooks/use-groups";
import { useRole } from "@/context/role";
import { cn } from "@/lib/utils";
import type { Group } from "@/types";
import type { RightItem, RightSection } from "@/types/permissions";

/** One visible right, with whether this editor may tick or untick it. */
interface ShownRight extends RightItem {
  editable: boolean;
}

function matches(q: string, ...texts: string[]) {
  return texts.some((t) => t.toLowerCase().includes(q));
}

function RoleFormDialog({
  open,
  onOpenChange,
  group,
  rights,
  loading,
  failed,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: Group | null;
  rights: RightSection[];
  loading: boolean;
  failed: boolean;
}) {
  const isEdit = group != null;
  const { user, hasPerm, refreshUser } = useAuth();
  // The super admin edits every right; everyone else only the rights they hold.
  const isSuper = !!user?.is_super_admin;
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const create = useCreateGroup();
  const update = useUpdateGroup();
  const busy = create.isPending || update.isPending;

  useEffect(() => {
    if (open) {
      setName(group?.name ?? "");
      setSelected(new Set(group?.permissions ?? []));
      setFilter("");
      setError(null);
    }
  }, [open, group]);

  // Someone who isn't the super admin gives or takes away only rights they hold themselves.
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return rights
      .map((section) => ({
        section: section.section,
        groups: section.groups
          .map((g) => ({
            ...g,
            rights: g.rights
              .filter((r) => !q || matches(q, r.label, r.description, g.title, section.section))
              .map((r): ShownRight => ({ ...r, editable: isSuper || hasPerm(r.perm) })),
          }))
          .filter((g) => g.rights.length > 0),
      }))
      .filter((section) => section.groups.length > 0);
  }, [rights, filter, isSuper, hasPerm]);

  const lockedAny = !isSuper && rights.some((s) => s.groups.some((g) => g.rights.some((r) => !hasPerm(r.perm))));

  function toggle(ids: number[], checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
    setError(null);
  }

  /** "Select all" covers the visible rights this editor may change. */
  function allBox(list: ShownRight[]) {
    const editable = list.filter((r) => r.editable);
    const ids = editable.map((r) => r.id);
    const on = ids.length > 0 && ids.every((id) => selected.has(id));
    return { ids, on, disabled: ids.length === 0 };
  }

  function failedSave(err: unknown) {
    const data = axios.isAxiosError(err) ? (err.response?.data as Record<string, unknown> | undefined) : undefined;
    const first = (v: unknown) => (Array.isArray(v) ? String(v[0]) : v == null ? "" : String(v));
    setError(first(data?.permissions) || first(data?.name) || first(data?.detail) || null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const payload = { name: name.trim(), permissions: [...selected] };
    if (isEdit) {
      // A role I hold changes my own rights: fetch them again.
      const mine = !!user?.groups?.includes(group.id);
      const done = () => {
        onOpenChange(false);
        if (mine) void refreshUser();
      };
      update.mutate({ id: group.id, payload }, { onSuccess: done, onError: failedSave });
    } else {
      create.mutate(payload, { onSuccess: () => onOpenChange(false), onError: failedSave });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Only the rights list scrolls; the name and buttons stay put. */}
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="line-clamp-2 [overflow-wrap:anywhere]">
            {isEdit ? `Edit role: ${group.name}` : "Create role"}
          </DialogTitle>
          <DialogDescription className="sr-only">Role name and rights</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="space-y-2">
            <Label htmlFor="role-name" required>Role name</Label>
            <Input
              id="role-name"
              required
              maxLength={150}
              placeholder="Counselor"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Label>Rights ({selected.size} selected)</Label>
              <div className="relative">
                <Search className="text-muted-foreground absolute top-2 left-2 size-3.5" />
                <Input
                  className="h-8 w-56 pl-7 text-xs"
                  placeholder="Search rights…"
                  aria-label="Search rights"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  // Enter here searches; it must not save the role.
                  onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                />
              </div>
            </div>
            {lockedAny && (
              <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <Lock className="size-3" /> Greyed-out rights are ones you don't have yourself, so you can't give or
                take them away.
              </p>
            )}
            <div className="relative min-h-0 flex-1 space-y-5 overflow-y-auto rounded-md border p-3">
              {loading ? (
                <div className="space-y-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-5 w-full" />
                  ))}
                </div>
              ) : failed || rights.length === 0 ? (
                <p className="text-muted-foreground text-sm">Could not load the rights.</p>
              ) : (
                shown.length === 0 && <p className="text-muted-foreground text-sm">No rights match.</p>
              )}
              {shown.map((section) => {
                const sectionAll = allBox(section.groups.flatMap((g) => g.rights));
                return (
                  <section key={section.section} className="space-y-3">
                    <label className="bg-card sticky -top-3 z-10 -mx-3 flex items-center gap-2 border-b px-3 py-1.5">
                      <Checkbox
                        checked={sectionAll.on}
                        disabled={sectionAll.disabled}
                        onCheckedChange={(v) => toggle(sectionAll.ids, v === true)}
                        aria-label={`Select all in ${section.section}`}
                      />
                      <span className="text-sm font-semibold">{section.section}</span>
                    </label>
                    {section.groups.map((g) => {
                      const groupAll = allBox(g.rights);
                      const count = g.rights.filter((r) => selected.has(r.id)).length;
                      return (
                        <div key={g.key} className="space-y-1.5 pl-1">
                          <label className="flex items-center gap-2">
                            <Checkbox
                              checked={groupAll.on}
                              disabled={groupAll.disabled}
                              onCheckedChange={(v) => toggle(groupAll.ids, v === true)}
                              aria-label={`Select all ${g.title}`}
                            />
                            <span className="text-muted-foreground text-xs font-semibold uppercase">{g.title}</span>
                            {count > 0 && (
                              <span className="text-muted-foreground text-xs">
                                {count}/{g.rights.length}
                              </span>
                            )}
                          </label>
                          <div className="grid gap-x-4 gap-y-1.5 pl-6 sm:grid-cols-2">
                            {g.rights.map((r) => (
                              <label
                                key={r.id}
                                className={cn("flex items-start gap-2 text-sm", !r.editable && "opacity-60")}
                                title={r.editable ? r.description || undefined : "You don't have this right yourself"}
                              >
                                <Checkbox
                                  className="mt-0.5"
                                  checked={selected.has(r.id)}
                                  disabled={!r.editable}
                                  onCheckedChange={(v) => toggle([r.id], v === true)}
                                />
                                <span className="min-w-0">
                                  <span className="flex items-center gap-1">
                                    {r.label}
                                    {!r.editable && <Lock className="text-muted-foreground size-3" />}
                                  </span>
                                  {r.description && (
                                    <span className="text-muted-foreground block text-xs">{r.description}</span>
                                  )}
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </section>
                );
              })}
            </div>
            {error && <p className="text-destructive text-sm">{error}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={busy || !name.trim()}>
              {busy ? "Saving…" : isEdit ? "Save role" : "Create role"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function RolesPage() {
  const { can } = useRole();
  // Roles are changed with a role right (add, edit or delete); others go back to the dashboard.
  if (!can("roles.view")) return <Navigate to="/" replace />;
  return <RolesScreen />;
}

function RolesScreen() {
  const groups = useGroups();
  const { can } = useRole();
  const canAdd = can("roles.add");
  const canChange = can("roles.change");
  const canDelete = can("roles.delete");
  // The list of rights needs add or change.
  const rights = useGroupedRights(canAdd || canChange);
  const deleteGroup = useDeleteGroup();
  const { user, refreshUser } = useAuth();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Group | null>(null);
  const [deleting, setDeleting] = useState<Group | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">
            Roles &amp; permissions
          </h1>
          <p className="font-general-sans mt-1 leading-5 text-[#4a5565]">
            What each role may see and do. Everyone can do exactly what their roles allow.
          </p>
        </div>
        {canAdd && (
          <Button
            aria-keyshortcuts="N"
            variant="brand"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus /> Create role
          </Button>
        )}
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Role</TableHead>
              <TableHead>Permissions</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.isLoading &&
              Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={3}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))}
            {groups.isError && (
              <TableRow>
                <TableCell colSpan={3} className="text-muted-foreground py-10 text-center">
                  Could not load roles.
                </TableCell>
              </TableRow>
            )}
            {groups.data?.results.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="text-muted-foreground py-10 text-center">
                  No roles yet.
                </TableCell>
              </TableRow>
            )}
            {groups.data?.results.map((g) => (
              <TableRow key={g.id}>
                <TableCell className="max-w-xs font-medium whitespace-normal">
                  <span className="line-clamp-2 [overflow-wrap:anywhere]" title={g.name}>
                    {g.name}
                  </span>
                  {g.name === "Administrator" && (
                    <span className="text-muted-foreground block text-xs font-normal">
                      Every right. Former admins have it.
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant="secondary">
                    {g.permissions.length} {g.permissions.length === 1 ? "permission" : "permissions"}
                  </Badge>
                </TableCell>
                <TableCell>
                  {(canChange || canDelete) && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon">
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {canChange && (
                          <DropdownMenuItem
                            onSelect={() => {
                              setEditing(g);
                              setFormOpen(true);
                            }}
                          >
                            Edit
                          </DropdownMenuItem>
                        )}
                        {canDelete && (
                          <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(g)}>
                            Delete
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <RoleFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        group={editing}
        rights={rights.data?.sections ?? []}
        loading={rights.isLoading}
        failed={rights.isError}
      />

      <AlertDialog open={deleting != null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="line-clamp-3 [overflow-wrap:anywhere]">Delete role "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Users assigned this role will lose its permissions. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleting) {
                  // Losing a role I hold changes my own rights: fetch them again.
                  const mine = !!user?.groups?.includes(deleting.id);
                  deleteGroup.mutate(deleting.id, { onSuccess: () => mine && void refreshUser() });
                }
                setDeleting(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
