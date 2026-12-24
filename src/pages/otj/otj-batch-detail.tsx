import {
  ArrowLeft,
  Link2,
  MoreHorizontal,
  PencilLine,
  Plus,
  Search,
  Trash2,
  Unlink,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ReasonDialog } from "@/components/reason-dialog";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRole } from "@/context/role";
import {
  useDeleteOtjBatch,
  useOtjBatch,
  useOtjBatchMembers,
  useRemoveManyOtj,
  useRemoveOtjMember,
  useSaveOtjBatch,
  useUnassignManyOtj,
  useUnassignOtjMember,
} from "@/hooks/use-otj";
import { apiErrorMessage } from "@/lib/api";
import { formatDate, formatPhone } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import type { OtjBatchStatus, OtjMember } from "@/types/otj";
import { STATUS_LABEL, STATUS_OPTIONS, npr } from "./format";
import {
  AddManyOtjMembersDialog,
  AddOtjMemberDialog,
  AssignManyOtjDialog,
  AssignOtjMemberDialog,
  EditOtjMemberDialog,
} from "./member-dialogs";
import { OtjBatchDialog } from "./otj-batch-dialog";
import { OTJ_HEADING, OtjStatusBadge, PaidBadge, Tile } from "./parts";
import { OtjPaymentsList, RecordOtjPaymentDialog } from "./payments";

/** "Python · Batch 15", or "Python · No batch yet"; null with no course. */
function seatText(m: OtjMember) {
  const e = m.enrollment;
  if (!e) return null;
  return [e.course_name, e.current_batch_name ?? "No batch yet"].join(" · ");
}

/** What changing the status does, for the confirm. */
const STATUS_EFFECT: Record<OtjBatchStatus, string> = {
  upcoming: "It takes new students.",
  running: "It takes new students.",
  closed: "A closed batch takes no new students. Payments can still be recorded.",
  completed:
    "The program is over: it takes no new students, payments can still be recorded, and all its students show on the Ledger page. Setting another status later takes them off Ledger.",
};

/** One OTJ batch: its students with fee, paid, due and course seat, and the partner's payments. */
export default function OtjBatchPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { can } = useRole();
  const batchId = id ? Number(id) : null;
  const batchQ = useOtjBatch(batchId);
  const membersQ = useOtjBatchMembers(batchId);
  const batch = batchQ.data;
  const members = useMemo(() => membersQ.data ?? [], [membersQ.data]);
  const [search, setSearch] = useState("");

  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addingMany, setAddingMany] = useState(false);
  const [paying, setPaying] = useState<{ memberIds?: number[] } | null>(null);
  const [assigning, setAssigning] = useState<OtjMember | null>(null);
  const [editingMember, setEditingMember] = useState<OtjMember | null>(null);
  const [unassigning, setUnassigning] = useState<OtjMember | null>(null);
  const [removing, setRemoving] = useState<OtjMember | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [statusChange, setStatusChange] = useState<OtjBatchStatus | null>(null);
  // Ticked rows, for the bulk bar.
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const [bulkAssign, setBulkAssign] = useState(false);
  const [bulkUnassign, setBulkUnassign] = useState(false);
  const [bulkRemove, setBulkRemove] = useState(false);

  const save = useSaveOtjBatch();
  const deleteBatch = useDeleteOtjBatch();
  const remove = useRemoveOtjMember();
  const unassign = useUnassignOtjMember();
  const unassignMany = useUnassignManyOtj(batchId ?? 0);
  const removeMany = useRemoveManyOtj(batchId ?? 0);

  const canAddMembers = can("otj.members.add");
  const canEditMembers = can("otj.members.edit");
  const canAssign = canEditMembers && can("enrollment.manage");
  const canRemove = can("otj.members.delete");
  const canPay = can("otj.payments.add");
  const canEditBatch = can("otj.batches.edit");

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      [m.name, m.phone, m.email, m.reference_number].some((v) => v?.toLowerCase().includes(q)),
    );
  }, [members, search]);
  // Only members still on the page stay ticked (after a remove or a reload).
  const tickedMembers = useMemo(() => members.filter((m) => ticked.has(m.id)), [members, ticked]);
  const allShownTicked = shown.length > 0 && shown.every((m) => ticked.has(m.id));
  const someShownTicked = shown.some((m) => ticked.has(m.id));
  const tickedOwing = tickedMembers.filter((m) => Number(m.due) > 0);
  const tickedWithCourse = tickedMembers.filter((m) => m.enrollment != null);

  function toggle(id: number, on: boolean) {
    setTicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }
  function tickShown(on: boolean) {
    setTicked((prev) => {
      const next = new Set(prev);
      for (const m of shown) {
        if (on) next.add(m.id);
        else next.delete(m.id);
      }
      return next;
    });
  }
  const clearTicks = () => setTicked(new Set());

  const back = (
    <Link
      to={batch ? `/otj/partners/${batch.partner}` : "/otj"}
      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
    >
      <ArrowLeft className="size-4" /> {batch?.partner_name ?? "OTJ"}
    </Link>
  );

  if (batchQ.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-36 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }
  if (!batch) {
    return (
      <div className="space-y-6">
        {back}
        <div className="flex min-h-[40dvh] items-center justify-center">
          <h1 className="text-xl font-semibold">OTJ batch not found</h1>
        </div>
      </div>
    );
  }

  const t = batch.totals;
  const completed = batch.status === "completed";
  // Closed and completed batches take no new students.
  const closed = batch.status === "closed" || completed;
  const hasDue = Number(t.due) > 0;
  const rowActions = canAssign || canEditMembers || canRemove || canPay;
  const canTick = canAssign || canRemove || canPay;
  const cols = 6 + (canTick ? 1 : 0) + (rowActions ? 1 : 0);

  return (
    <div className="space-y-6">
      {back}

      <Card className="gap-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-general-sans text-sm text-neutral-500">{batch.partner_name}</p>
            <h1 className={OTJ_HEADING}>{batch.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {canEditBatch ? (
                <Select
                  value={batch.status}
                  onValueChange={(v) => v !== batch.status && setStatusChange(v as OtjBatchStatus)}
                >
                  <SelectTrigger className="h-7 w-auto gap-1.5 text-xs" aria-label="Status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <OtjStatusBadge status={batch.status} />
              )}
              {completed && (
                <Badge variant="brand" title="Its students show on the Ledger page">
                  On Ledger
                </Badge>
              )}
              <span className="text-muted-foreground text-sm">
                {batch.start_date || batch.end_date
                  ? `${formatDate(batch.start_date ?? undefined)} – ${batch.end_date ? formatDate(batch.end_date) : "open"} · `
                  : ""}
                {npr(batch.fee_per_student)} per student, paid by the partner
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {canAddMembers && !closed && (
              <>
                <Button variant="outline" onClick={() => setAddingMany(true)}>
                  <Users /> Add many
                </Button>
                <Button variant="outline" onClick={() => setAdding(true)}>
                  <UserPlus /> Add student
                </Button>
              </>
            )}
            {canPay && hasDue && (
              <Button variant="brand" onClick={() => setPaying({})}>
                <Wallet /> Record payment
              </Button>
            )}
            {(canEditBatch || can("otj.batches.delete")) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="More for this batch">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {canEditBatch && (
                    <DropdownMenuItem onSelect={() => setEditing(true)}>
                      <PencilLine /> Edit
                    </DropdownMenuItem>
                  )}
                  {can("otj.batches.delete") && members.length === 0 && !membersQ.isLoading && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
                        <Trash2 /> Delete
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
        {batch.notes && <p className="text-muted-foreground text-sm whitespace-pre-line">{batch.notes}</p>}
        {completed ? (
          <p className="text-muted-foreground text-sm">
            Completed{batch.completed_at ? ` on ${formatDate(batch.completed_at)}` : ""}: the program is over and its
            students show on the{" "}
            <Link to="/ledger" className="text-foreground font-medium hover:underline">
              Ledger
            </Link>{" "}
            page. It takes no new students; payments can still be recorded.
          </p>
        ) : (
          closed && (
            <p className="text-muted-foreground text-sm">
              Closed: it takes no new students. Payments can still be recorded.
            </p>
          )
        )}
      </Card>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Tile label="Students" value={t.members} tone="otj" />
        <Tile
          label="Have a course"
          value={
            <>
              {batch.assigned_count} of {t.members}
              <span className="text-muted-foreground text-sm font-normal"> · {batch.seated_count ?? 0} in batches</span>
            </>
          }
        />
        <Tile label="Billed to partner" value={npr(t.fee)} />
        <Tile label="Collected" value={npr(t.paid)} tone="paid" />
        <Tile label="Due" value={npr(t.due)} tone="due" />
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">
            Students <span className="text-muted-foreground font-normal">({members.length})</span>
          </h2>
          <div className="relative w-72 max-w-full">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              placeholder="Search name, phone or email"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {tickedMembers.length > 0 && (
          <div
            role="toolbar"
            aria-label="Ticked students"
            className="bg-brand/5 border-brand/30 flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2"
          >
            <span className="text-sm font-medium">
              {tickedMembers.length} ticked
            </span>
            <span className="bg-border mx-1 h-5 w-px" aria-hidden />
            {canAssign && (
              <Button size="sm" variant="outline" onClick={() => setBulkAssign(true)}>
                <Link2 /> Assign course
              </Button>
            )}
            {canAssign && (
              <Button
                size="sm"
                variant="outline"
                disabled={tickedWithCourse.length === 0}
                title={tickedWithCourse.length === 0 ? "None of them has a course" : undefined}
                onClick={() => setBulkUnassign(true)}
              >
                <Unlink /> Not assigned
              </Button>
            )}
            {canPay && (
              <Button
                size="sm"
                variant="outline"
                disabled={tickedOwing.length === 0}
                title={tickedOwing.length === 0 ? "Nothing due for them" : undefined}
                onClick={() => setPaying({ memberIds: tickedOwing.map((m) => m.id) })}
              >
                <Wallet /> Record payment
              </Button>
            )}
            {canRemove && (
              <Button
                size="sm"
                variant="outline"
                className="text-destructive hover:text-destructive"
                onClick={() => setBulkRemove(true)}
              >
                <Trash2 /> Remove
              </Button>
            )}
            <Button size="sm" variant="ghost" className="ml-auto" onClick={clearTicks}>
              <X /> Clear
            </Button>
          </div>
        )}

        <div className="bg-card overflow-x-auto rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                {canTick && (
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Tick all shown"
                      checked={allShownTicked ? true : someShownTicked ? "indeterminate" : false}
                      onCheckedChange={(on) => tickShown(on === true)}
                      disabled={shown.length === 0}
                    />
                  </TableHead>
                )}
                <TableHead>Student</TableHead>
                <TableHead>Course</TableHead>
                <TableHead className="text-right">Fee</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Due</TableHead>
                <TableHead>Status</TableHead>
                {rowActions && <TableHead className="w-24" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {membersQ.isLoading &&
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={cols}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {!membersQ.isLoading && shown.length === 0 && (
                <TableRow>
                  <TableCell colSpan={cols} className="text-muted-foreground py-10 text-center">
                    {members.length === 0
                      ? "No one in this OTJ batch yet. Add students, or paste a list with Add many."
                      : "No students match."}
                  </TableCell>
                </TableRow>
              )}
              {shown.map((m) => {
                const due = Number(m.due);
                const seat = seatText(m);
                const isTicked = ticked.has(m.id);
                return (
                  <TableRow key={m.id} data-state={isTicked ? "selected" : undefined}>
                    {canTick && (
                      <TableCell>
                        <Checkbox
                          aria-label={`Tick ${m.name}`}
                          checked={isTicked}
                          onCheckedChange={(on) => toggle(m.id, on === true)}
                        />
                      </TableCell>
                    )}
                    <TableCell className="min-w-[12rem]">
                      <Link to={`/leads/${m.lead}`} className="font-medium hover:underline">
                        {m.name}
                      </Link>
                      <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1 text-xs">
                        {m.phone && <span>{formatPhone(m.phone)}</span>}
                        <span className="font-mono">{m.reference_number}</span>
                        <Badge variant={m.is_student ? "brand" : "outline"}>{m.is_student ? "Student" : "Lead"}</Badge>
                      </div>
                      {m.notes && <p className="text-muted-foreground mt-0.5 line-clamp-1 text-xs">{m.notes}</p>}
                    </TableCell>
                    <TableCell>
                      {seat ? (
                        m.enrollment?.current_batch != null ? (
                          <Link
                            to={`/batches/${m.enrollment.current_batch}`}
                            className="inline-flex items-center gap-1 text-sm hover:underline"
                          >
                            <Link2 className="text-muted-foreground size-3.5" /> {seat}
                          </Link>
                        ) : (
                          <span className="text-sm">
                            {m.enrollment?.course_name}
                            <span className="text-muted-foreground"> · No batch yet</span>
                          </span>
                        )
                      ) : canAssign ? (
                        <Button size="sm" variant="ghost" className="-ml-2" onClick={() => setAssigning(m)}>
                          <Plus /> Assign course
                        </Button>
                      ) : (
                        <span className="text-muted-foreground text-sm">Not assigned</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{npr(m.fee)}</TableCell>
                    <TableCell className="text-right tabular-nums">{npr(m.paid)}</TableCell>
                    <TableCell className={cn("text-right font-semibold tabular-nums", due > 0 && "text-amber-700")}>
                      {npr(m.due)}
                    </TableCell>
                    <TableCell>
                      <PaidBadge fee={m.fee} paid={m.paid} due={m.due} />
                    </TableCell>
                    {rowActions && (
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          {canPay && due > 0 && (
                            <Button size="sm" variant="outline" onClick={() => setPaying({ memberIds: [m.id] })}>
                              Pay
                            </Button>
                          )}
                          {(canAssign || canEditMembers || canRemove) && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="size-8" aria-label={`More for ${m.name}`}>
                                  <MoreHorizontal />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-52">
                                {canAssign && (
                                  <DropdownMenuItem onSelect={() => setAssigning(m)}>
                                    <Link2 />{" "}
                                    {!m.enrollment
                                      ? "Assign course"
                                      : m.enrollment.current_batch == null
                                        ? "Give a batch or change course"
                                        : "Change batch or course"}
                                  </DropdownMenuItem>
                                )}
                                {canAssign && m.enrollment && (
                                  <DropdownMenuItem onSelect={() => setUnassigning(m)}>
                                    <Unlink /> Not assigned
                                  </DropdownMenuItem>
                                )}
                                {canEditMembers && (
                                  <DropdownMenuItem onSelect={() => setEditingMember(m)}>
                                    <PencilLine /> Edit fee or notes
                                  </DropdownMenuItem>
                                )}
                                {canRemove && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(m)}>
                                      <Trash2 /> Remove
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </section>

      {can("otj.payments.view") && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">Payments from {batch.partner_name}</h2>
          <OtjPaymentsList params={{ otj_batch: batch.id }} />
        </section>
      )}

      <OtjBatchDialog open={editing} onClose={() => setEditing(false)} batch={batch} />
      <AddOtjMemberDialog open={adding} onClose={() => setAdding(false)} batch={batch} />
      <AddManyOtjMembersDialog open={addingMany} onClose={() => setAddingMany(false)} batch={batch} />
      <RecordOtjPaymentDialog
        open={paying != null}
        onClose={() => setPaying(null)}
        partner={{ id: batch.partner, name: batch.partner_name }}
        batchId={batch.id}
        memberIds={paying?.memberIds}
      />
      <AssignManyOtjDialog
        batch={batch}
        members={bulkAssign ? tickedMembers : null}
        onClose={() => setBulkAssign(false)}
        onDone={clearTicks}
      />
      <ReasonDialog
        open={bulkUnassign}
        onClose={() => setBulkUnassign(false)}
        title={`Not assigned: ${tickedWithCourse.length} ${tickedWithCourse.length === 1 ? "student" : "students"}`}
        description={`They leave their course (and batch). Their OTJ enrollments are cancelled; no money is on them.${
          tickedMembers.length > tickedWithCourse.length
            ? ` ${tickedMembers.length - tickedWithCourse.length} ticked with no course are skipped.`
            : ""
        }`}
        confirmLabel="Take out"
        destructive
        pending={unassignMany.isPending}
        onConfirm={(reason) =>
          unassignMany.mutate(
            { members: tickedMembers.map((m) => m.id), reason },
            {
              onSuccess: () => {
                setBulkUnassign(false);
                clearTicks();
              },
              // All or nothing: keep the rows ticked and say who was refused.
              onError: (e) => toast.error(apiErrorMessage(e, "Could not take them out of their course")),
            },
          )
        }
      />
      <AlertDialog open={bulkRemove} onOpenChange={(o) => !o && !removeMany.isPending && setBulkRemove(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {tickedMembers.length} {tickedMembers.length === 1 ? "student" : "students"} from {batch.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Their leads stay. All or nothing: refused if the partner has paid for any of them or any has a course.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeMany.isPending}>Back</AlertDialogCancel>
            <Button
              variant="destructive"
              loading={removeMany.isPending}
              onClick={() =>
                removeMany.mutate(
                  tickedMembers.map((m) => m.id),
                  {
                    onSuccess: () => {
                      setBulkRemove(false);
                      clearTicks();
                    },
                    onError: (e) => {
                      setBulkRemove(false);
                      toast.error(apiErrorMessage(e, "Could not remove them"));
                    },
                  },
                )
              }
            >
              Remove
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AssignOtjMemberDialog member={assigning} onClose={() => setAssigning(null)} />
      <EditOtjMemberDialog member={editingMember} onClose={() => setEditingMember(null)} />

      <ReasonDialog
        open={unassigning != null}
        onClose={() => setUnassigning(null)}
        title="Not assigned"
        description={
          unassigning
            ? `${unassigning.name} leaves ${seatText(unassigning) ?? "the course"}. Their OTJ enrollment is cancelled; no money is on it.`
            : undefined
        }
        confirmLabel="Take out"
        destructive
        pending={unassign.isPending}
        onConfirm={(reason) =>
          unassigning && unassign.mutate({ id: unassigning.id, reason }, { onSuccess: () => setUnassigning(null) })
        }
      />

      <AlertDialog open={removing != null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They leave {batch.name}; their lead stays. Not possible once the partner has paid for them or while they
              have a course (take them out with Not assigned first).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <Button
              variant="destructive"
              loading={remove.isPending}
              onClick={() => removing && remove.mutate(removing.id, { onSettled: () => setRemoving(null) })}
            >
              Remove
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleting} onOpenChange={(o) => !o && setDeleting(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {batch.name}?</AlertDialogTitle>
            <AlertDialogDescription>It has no students. This can't be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <Button
              variant="destructive"
              loading={deleteBatch.isPending}
              onClick={() =>
                deleteBatch.mutate(batch.id, {
                  onSuccess: () => navigate(`/otj/partners/${batch.partner}`),
                  onSettled: () => setDeleting(false),
                })
              }
            >
              Delete
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={statusChange != null} onOpenChange={(o) => !o && setStatusChange(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Set {batch.name} to {statusChange ? STATUS_LABEL[statusChange] : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {statusChange ? STATUS_EFFECT[statusChange] : ""}
              {completed && statusChange && statusChange !== "completed"
                ? " Its students come off the Ledger page."
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <Button
              variant="brand"
              loading={save.isPending}
              onClick={() =>
                statusChange &&
                save.mutate({ id: batch.id, payload: { status: statusChange } }, { onSettled: () => setStatusChange(null) })
              }
            >
              Set to {statusChange ? STATUS_LABEL[statusChange] : ""}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
