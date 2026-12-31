import { useQuery } from "@tanstack/react-query";
import { ArrowRightLeft, Download, GraduationCap, MoreHorizontal, PhoneCall, Receipt, Repeat, Search, Shuffle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { BulkEmailButton } from "@/components/bulk-email-button";
import { BulkMessageButtons } from "@/components/messages/message-buttons";
import { BulkBar, TickAllBox, TickBox } from "@/components/bulk-select";
import { Chip } from "@/components/chips";
import { JoinBadge, RepeatBadge } from "@/components/join-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import { useWorkspace } from "@/context/workspace";
import { useBatchSheet, useBatchStudents } from "@/hooks/use-batches";
import { useSendableChannels } from "@/hooks/use-messages";
import { type Ticks, useTicks } from "@/hooks/use-ticks";
import { saveCsv } from "@/lib/download";
import { formatDate, formatNPR, formatPhone } from "@/lib/leads-format";
import { telHref } from "@/lib/phone";
import { canSit } from "@/lib/seats";
import { cn } from "@/lib/utils";
import { leadsService } from "@/services/leads.service";
import { ChangeDialog } from "@/pages/leads/components/change-dialog";
import { PaymentDialog } from "@/pages/leads/components/enrollment-dialogs";
import { LogCallDialog } from "@/pages/leads/components/log-call-dialog";
import { RepeatDialog } from "@/pages/leads/components/repeat-dialog";
import { TransferDialog } from "@/pages/leads/components/transfer-dialog";
import { EnrollDialog } from "@/pages/leads/components/enroll-dialog";
import type {
  BatchJrpWaitingRow,
  BatchSection,
  BatchSheetRow,
  BatchStudentRow,
  CourseBatch,
  SheetPaidStatus,
} from "@/types";

const STATUS_STYLE: Record<SheetPaidStatus, { pill: string; bar: string }> = {
  full: { pill: "border-emerald-200 bg-emerald-50 text-emerald-700", bar: "bg-emerald-500" },
  above_half: { pill: "border-sky-200 bg-sky-50 text-sky-700", bar: "bg-sky-500" },
  half: { pill: "border-amber-200 bg-amber-50 text-amber-800", bar: "bg-amber-400" },
  below_half: { pill: "border-orange-200 bg-orange-50 text-orange-700", bar: "bg-orange-500" },
  unpaid: { pill: "border-red-200 bg-red-50 text-red-700", bar: "bg-red-500" },
};

/** "30,000" (no currency: the column says NPR). */
function npr(value: string | number | undefined | null) {
  const n = Number(value ?? 0);
  return n ? n.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : "—";
}

/** The /students/ row of each enrollment: its table, join type and home money. */
type InfoMap = Map<number, BatchStudentRow>;

/**
 * Paid (payments plus credit from an earlier course) and left, from the money
 * of the enrollment that holds the fee when /students/ has it, else the sheet's.
 */
function moneyOf(r: BatchSheetRow, info?: BatchStudentRow) {
  const m = info?.money;
  if (!m) return { paid: Number(r.paid ?? 0), left: Number(r.left ?? 0), credit: 0 };
  const credit = Number(m.credit);
  return { paid: Number(m.paid) + credit, left: Number(m.due), credit };
}

function sum(rows: BatchSheetRow[], info: InfoMap, key: "paid" | "left") {
  return rows.reduce((total, r) => total + moneyOf(r, info.get(r.enrollment))[key], 0);
}

const GROUP_TITLE: Record<BatchSection, string> = {
  refund: "Refund",
  students: "Students",
  jrp: "JRP students",
  repeat: "Batch repeat",
  otj: "OTJ students",
};

/** The order of the tables when /students/ doesn't say (it sends `sections`). */
const DEFAULT_SECTIONS: BatchSection[] = ["students", "jrp", "repeat", "otj"];

/**
 * The table a seated row belongs in: its one `section`. Moved in is a tag on
 * the row, not a table. Without /students/ the sheet's own split is used.
 */
function groupOf(info: BatchStudentRow | undefined, fromRepeat: boolean): BatchSection {
  return info?.section ?? (fromRepeat ? "repeat" : "students");
}

/** Loads the enrollment, then asks Change batch or course. */
function RowChangeDialog({ row, onClose }: { row: BatchSheetRow | null; onClose: () => void }) {
  const q = useQuery({
    queryKey: ["lead", "enrollment", row?.lead, row?.enrollment],
    queryFn: () => leadsService.enrollment(row!.lead, row!.enrollment),
    enabled: row != null,
  });
  if (!row || !q.data || q.data.id !== row.enrollment) return null;
  return <ChangeDialog leadId={row.lead} enrollment={q.data} open onClose={onClose} />;
}

/**
 * Loads the enrollment that holds the seat (a repeat row's first enrollment),
 * then asks Repeat in another batch of the same course.
 */
function RowRepeatDialog({
  target,
  onClose,
}: {
  target: { lead: number; enrollment: number; name: string } | null;
  onClose: () => void;
}) {
  const q = useQuery({
    queryKey: ["lead", "enrollment", target?.lead, target?.enrollment],
    queryFn: () => leadsService.enrollment(target!.lead, target!.enrollment),
    enabled: target != null,
  });
  const loaded = target != null && q.data?.id === target.enrollment ? q.data : null;
  const blocked = loaded != null && !canSit(loaded);
  useEffect(() => {
    if (!blocked || !target) return;
    toast.error(`${target.name} can't repeat: only a confirmed, active or completed enrollment can.`);
    onClose();
  }, [blocked, target, onClose]);
  if (!target || !loaded || blocked) return null;
  return <RepeatDialog leadId={target.lead} enrollment={loaded} open onClose={onClose} />;
}

/**
 * The batch as the team's batch sheet: a row per student with the fee, the
 * discounts, what is paid and left, the paid status, address, how they study
 * and the newest call note. Students from another batch are listed apart
 * (Batch repeat), and paused ones after them.
 */
export function BatchSheet({ batch }: { batch: CourseBatch }) {
  const sheetQ = useBatchSheet(batch.id);
  const sheet = sheetQ.data;
  const [status, setStatus] = useState<SheetPaidStatus | "all">("all");
  const [owing, setOwing] = useState(false);
  const [search, setSearch] = useState("");
  // Who to log a call with: a sheet row, or a JRP lead not enrolled yet.
  const [calling, setCalling] = useState<Pick<BatchSheetRow, "lead" | "name" | "phone"> | null>(null);
  const [paying, setPaying] = useState<{ lead: number; enrollment: number } | null>(null);
  const [changing, setChanging] = useState<BatchSheetRow | null>(null);
  const [repeating, setRepeating] = useState<{ lead: number; enrollment: number; name: string } | null>(null);
  const [enrolling, setEnrolling] = useState<BatchJrpWaitingRow | null>(null);
  const money = !!sheet?.sees_money;
  const shifts = (batch.shifts?.length ?? 0) > 1;
  const studentsQ = useBatchStudents(batch.id);
  const info = useMemo<InfoMap>(() => {
    const map: InfoMap = new Map();
    for (const r of [...(studentsQ.data?.seated ?? []), ...(studentsQ.data?.paused ?? [])]) {
      map.set(r.enrollment, r);
    }
    return map;
  }, [studentsQ.data]);
  const { can } = useRole();
  const { workspaces } = useWorkspace();
  // Only the student moves: the enrollment, payments and this seat stay here.
  const canMove = can("students.transfer") && workspaces.length > 1;
  const [moving, setMoving] = useState<{ id: number; name: string }[]>([]);
  const actions: RowActions = {
    pay: can("payment.record") && money ? (lead, enrollment) => setPaying({ lead, enrollment }) : undefined,
    change: can("enrollment.manage") ? setChanging : undefined,
    repeat: can("enrollment.manage")
      ? (r, home) => setRepeating({ lead: r.lead, enrollment: home, name: r.name })
      : undefined,
    move: canMove ? (r) => setMoving([{ id: r.lead, name: r.name }]) : undefined,
  };
  // Ticked rows (by enrollment) for the bulk bar; they clear when the filters change.
  const canMessage = useSendableChannels().length > 0;
  const canEmail = can("email.send") || canMessage;
  const canTick = canEmail || canMove;
  const ticks = useTicks<number>({ status, owing, search });
  const people = useMemo(() => {
    const byEnrollment = new Map(
      [...(sheet?.students ?? []), ...(sheet?.repeat ?? []), ...(sheet?.paused ?? [])].map((r) => [r.enrollment, r]),
    );
    return ticks.ids.flatMap((id) => {
      const r = byEnrollment.get(id);
      return r ? [{ id: r.lead, name: r.name, email: r.email }] : [];
    });
  }, [sheet, ticks.ids]);

  const keep = useMemo(() => {
    const wanted = search.trim().toLowerCase();
    return (r: BatchSheetRow) =>
      (status === "all" || r.paid_status === status) &&
      (!owing || moneyOf(r, info.get(r.enrollment)).left > 0) &&
      (!wanted || [r.name, r.phone, r.email, r.student_id].some((v) => v?.toLowerCase().includes(wanted)));
  }, [search, status, owing, info]);

  if (sheetQ.isLoading || !sheet) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  const groups: Record<BatchSection, BatchSheetRow[]> = { refund: [], students: [], jrp: [], repeat: [], otj: [] };
  for (const r of sheet.students.filter(keep)) groups[groupOf(info.get(r.enrollment), false)].push(r);
  for (const r of sheet.repeat.filter(keep)) groups[groupOf(info.get(r.enrollment), true)].push(r);
  // JRP leads who picked this batch at Add student and haven't enrolled yet:
  // listed under JRP students, without money, and not counted in the seats.
  const wanted = search.trim().toLowerCase();
  const allWaiting = studentsQ.data?.jrp_waiting ?? [];
  const waiting =
    status === "all" && !owing
      ? allWaiting.filter((w) => !wanted || [w.name, w.phone].some((v) => v?.toLowerCase().includes(wanted)))
      : [];
  // In the server's order; a section the page doesn't know yet goes last.
  const order = [...(studentsQ.data?.sections ?? DEFAULT_SECTIONS)];
  for (const g of Object.keys(groups) as BatchSection[]) if (!order.includes(g)) order.push(g);
  const shownGroups = order.filter((g) => groups[g]?.length > 0 || (g === "jrp" && waiting.length > 0));
  const titled = shownGroups.length > 1 || (shownGroups.length === 1 && shownGroups[0] !== "students");
  const paused = sheet.paused.filter(keep);
  const changedCourse = studentsQ.data?.changed_course ?? [];
  const byStatus = sheet.totals.by_status;
  const count = sheet.totals.count;
  const label = batch.batch_number ? `Batch ${batch.batch_number}` : (batch.code ?? batch.name);
  const shownIds = [...shownGroups.flatMap((g) => groups[g]), ...paused].map((r) => r.enrollment);
  const tick = canTick ? ticks : undefined;

  function closeRepeat() {
    setRepeating(null);
  }

  function download() {
    const head = ["S.N", "Name", "Phone", "Email"];
    if (money) head.push("Full Amount", "One time Discount", "Additional Discount", "Paid Amount", "Remaining Amount", "Paid Status");
    head.push("Address", "Online / Office", "Feedback", "Last updated");
    const line = (r: BatchSheetRow, i: number) => {
      const m = moneyOf(r, info.get(r.enrollment));
      return [
        i + 1, r.name, r.phone, r.email,
        ...(money
          ? [Number(r.listed_fee ?? 0), Number(r.standard_discount ?? 0), Number(r.additional_discount ?? 0),
             m.paid, m.left, r.paid_status_display]
          : []),
        r.address, r.mode, r.note, r.note_at ? formatDate(r.note_at) : "",
      ];
    };
    const rows: (string | number | null | undefined)[][] = [head];
    shownGroups.forEach((g, at) => {
      if (at > 0 || titled) rows.push(...(at > 0 ? [[]] : []), [GROUP_TITLE[g]]);
      rows.push(...groups[g].map(line));
      if (g === "jrp" && waiting.length > 0) {
        rows.push([], ["JRP · not enrolled yet"], ...waiting.map((w, i) => [i + 1, w.name, w.phone, ""]));
      }
    });
    saveCsv(rows, `${batch.course_name ?? "Batch"} - ${label}.csv`);
  }

  return (
    <div className="space-y-5">
      <div className="bg-card flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border px-4 py-2.5">
        <Figure label="Students" value={String(count)} />
        {money && <Figure label="Paid" value={`NPR ${npr(sheet.totals.paid)}`} />}
        {money && (
          <Figure
            label="Remaining"
            value={`NPR ${npr(sheet.totals.left)}`}
            tone={Number(sheet.totals.left ?? 0) > 0 ? "due" : undefined}
          />
        )}
        {money && byStatus && count > 0 && (
          <div
            className="flex h-2 min-w-32 flex-1 overflow-hidden rounded-full"
            role="img"
            aria-label={sheet.paid_statuses.map((s) => `${s.label}: ${byStatus[s.value] ?? 0}`).join(", ")}
          >
            {sheet.paid_statuses.map((s) =>
              byStatus[s.value] ? (
                <div
                  key={s.value}
                  className={STATUS_STYLE[s.value].bar}
                  style={{ width: `${(byStatus[s.value] / count) * 100}%` }}
                  title={`${s.label}: ${byStatus[s.value]}`}
                />
              ) : null,
            )}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-72">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              placeholder="Search name, phone or email"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button variant="outline" onClick={download}>
            <Download /> Download
          </Button>
        </div>
        {money && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Paid status">
            <Chip active={status === "all"} onClick={() => setStatus("all")}>
              All {count}
            </Chip>
            {sheet.paid_statuses.map((s) => (
              <Chip key={s.value} active={status === s.value} onClick={() => setStatus(s.value)}>
                <span className={cn("size-2 rounded-full", STATUS_STYLE[s.value].bar)} />
                {s.label} {byStatus?.[s.value] ?? 0}
              </Chip>
            ))}
            <span className="bg-border mx-1 h-5 w-px" aria-hidden />
            <Chip active={owing} onClick={() => setOwing((v) => !v)}>
              Remaining payment
            </Chip>
          </div>
        )}
        {/* Ticks every row shown in every table below (Students, Batch repeat, Paused…); each header box ticks one table. */}
        {tick && shownIds.length > 0 && (
          <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-medium">
            <TickAllBox ticks={tick} ids={shownIds} label="Tick everyone in every table" />
            Select all <span className="text-muted-foreground font-normal">({shownIds.length})</span>
          </label>
        )}
      </div>

      {shownGroups.length === 0 && (
        <SheetTable rows={[]} info={info} actions={actions} money={money} shifts={shifts} onCall={setCalling} />
      )}
      {shownGroups.map((g) => (
        <section key={g} className="space-y-2">
          {titled && (
            <h3 className="text-sm font-semibold">
              {GROUP_TITLE[g]} <span className="text-muted-foreground font-normal">({groups[g].length})</span>
              {g === "jrp" && waiting.length > 0 && (
                <span className="text-muted-foreground font-normal"> · {waiting.length} not enrolled yet</span>
              )}
            </h3>
          )}
          {groups[g].length > 0 && (
            <SheetTable
              rows={groups[g]}
              info={info}
              actions={actions}
              money={money}
              shifts={shifts}
              onCall={setCalling}
              ticks={tick}
              totals={g !== "otj"}
            />
          )}
          {g === "jrp" && waiting.length > 0 && (
            <JrpWaitingTable
              rows={waiting}
              onEnroll={can("enrollment.create") ? setEnrolling : undefined}
              onCall={(w) => setCalling({ lead: w.lead, name: w.name, phone: w.phone })}
            />
          )}
        </section>
      ))}
      {paused.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">
            Paused <span className="text-muted-foreground font-normal">({paused.length})</span>
          </h3>
          <SheetTable
            rows={paused}
            info={info}
            actions={{ ...actions, repeat: undefined }}
            money={money}
            shifts={shifts}
            onCall={setCalling}
            ticks={tick}
          />
        </section>
      )}
      {changedCourse.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">
            Changed course <span className="text-muted-foreground font-normal">({changedCourse.length})</span>
          </h3>
          <p className="text-muted-foreground text-xs">
            They left this batch through Change course. What they paid here stays counted in this batch.
          </p>
          <div className="bg-card overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[40rem] border-collapse text-sm">
              <thead>
                <tr className="bg-muted/70 text-muted-foreground border-b text-left text-xs font-semibold">
                  <th className="px-3 py-2.5">Name</th>
                  <th className="px-3 py-2.5">Phone</th>
                  {money && <th className="px-3 py-2.5 text-right">Paid here</th>}
                  <th className="px-3 py-2.5">Now in</th>
                  <th className="px-3 py-2.5">Changed on</th>
                </tr>
              </thead>
              <tbody>
                {changedCourse.map((r) => (
                  <tr key={r.enrollment} className="border-b last:border-b-0">
                    <td className="px-3 py-2.5">
                      <Link to={`/enrollments/${r.enrollment}`} className="font-medium hover:underline">
                        {r.name}
                      </Link>
                      <div className="text-muted-foreground mt-0.5 flex items-center gap-1 text-xs">
                        {r.student_id && <span className="font-mono">{r.student_id}</span>}
                        <JoinBadge joinType={r.join_type} />
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{r.phone ? formatPhone(r.phone) : "—"}</td>
                    {money && <td className="px-3 py-2.5 text-right font-medium">{npr(r.money.paid)}</td>}
                    <td className="px-3 py-2.5">
                      <Link to={`/enrollments/${r.to_enrollment}`} className="hover:underline">
                        {r.to_course}
                      </Link>
                      {r.to_batch_name && <span className="text-muted-foreground"> · {r.to_batch_name}</span>}
                    </td>
                    <td className="text-muted-foreground px-3 py-2.5 whitespace-nowrap">
                      {r.changed_on ? formatDate(r.changed_on) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {canTick && (
        <BulkBar
          ticks={ticks}
          selectAll={
            ticks.size < shownIds.length
              ? { label: `Select all ${Math.min(shownIds.length, ticks.limit)} shown`, onSelect: () => ticks.setMany(shownIds, true) }
              : undefined
          }
        >
          {canEmail && (
            <>
              <BulkEmailButton target="enrollments" ids={ticks.ids} people={people} onSent={ticks.clear} />
              <BulkMessageButtons target="enrollments" ids={ticks.ids} onSent={ticks.clear} />
            </>
          )}
          {canMove && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                // By lead (every row has one); a student ticked twice (repeat rows) moves once.
                const byLead = new Map(people.map((p) => [p.id, { id: p.id, name: p.name }]));
                setMoving([...byLead.values()]);
              }}
            >
              <ArrowRightLeft /> Move to another workspace
            </Button>
          )}
        </BulkBar>
      )}
      <TransferDialog
        open={moving.length > 0}
        leads={moving}
        asStudents
        onClose={() => setMoving([])}
        onMoved={() => {
          if (moving.length > 1) ticks.clear();
        }}
      />

      <PaymentDialog
        open={paying != null}
        onClose={() => setPaying(null)}
        leadId={paying?.lead}
        enrollmentApiId={paying?.enrollment}
      />
      <RowChangeDialog row={changing} onClose={() => setChanging(null)} />
      <EnrollDialog
        open={enrolling != null}
        onClose={() => setEnrolling(null)}
        onDone={() => void studentsQ.refetch()}
        leadId={enrolling?.lead}
        leadName={enrolling?.name}
        courseId={batch.course}
        batchId={batch.id}
        title={`Enroll in ${batch.course_name ?? "the course"}`}
      />
      <RowRepeatDialog target={repeating} onClose={closeRepeat} />

      <LogCallDialog
        open={calling != null}
        onClose={() => {
          setCalling(null);
          void sheetQ.refetch();
        }}
        lead={calling ? { apiId: calling.lead, fullName: calling.name, primaryPhone: calling.phone } : null}
      />
    </div>
  );
}

/**
 * JRP leads who picked this batch at Add student and aren't enrolled in its
 * course yet: no money, not counted in the seats, with Enroll.
 */
function JrpWaitingTable({
  rows,
  onEnroll,
  onCall,
}: {
  rows: BatchJrpWaitingRow[];
  onEnroll?: (row: BatchJrpWaitingRow) => void;
  onCall: (row: BatchJrpWaitingRow) => void;
}) {
  const th = "bg-muted/70 text-muted-foreground px-3 py-2.5 text-left text-xs font-semibold whitespace-nowrap";
  const td = "px-3 py-2.5 align-top";
  return (
    <div className="bg-card overflow-x-auto rounded-xl border border-dashed">
      <table className="w-full min-w-[40rem] border-collapse text-sm">
        <thead>
          <tr className="border-b">
            <th className={cn(th, "w-10 text-center")}>S.N</th>
            <th className={th}>Name</th>
            <th className={th}>Phone</th>
            <th className={th}>Counselor</th>
            <th className={th}>Added</th>
            <th className={th} aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {rows.map((w, i) => (
            <tr key={w.lead} className="hover:bg-muted/40 border-b last:border-b-0">
              <td className={cn(td, "text-muted-foreground text-center")}>{i + 1}</td>
              <td className={cn(td, "min-w-[11rem]")}>
                <Link to={`/leads/${w.lead}`} className="font-medium hover:underline">
                  {w.name}
                </Link>
                <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs">
                  <JoinBadge joinType="jrp" />
                  <Badge variant="secondary">Not enrolled yet</Badge>
                </div>
              </td>
              <td className={cn(td, "whitespace-nowrap")}>
                {w.phone ? (
                  <a href={telHref(w.phone)} className="hover:underline">
                    {formatPhone(w.phone)}
                  </a>
                ) : (
                  "—"
                )}
              </td>
              <td className={td}>{w.counselor_name || <span className="text-muted-foreground">Not assigned</span>}</td>
              <td className={cn(td, "text-muted-foreground whitespace-nowrap")}>{formatDate(w.added_at)}</td>
              <td className={cn(td, "whitespace-nowrap")}>
                <div className="flex items-center justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    title="Log call"
                    aria-label={`Log call with ${w.name}`}
                    onClick={() => onCall(w)}
                  >
                    <PhoneCall className="size-3.5" />
                  </Button>
                  {onEnroll && (
                    <Button size="sm" variant="outline" className="h-7" onClick={() => onEnroll(w)}>
                      <GraduationCap /> Enroll
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One figure in the summary strip: "Paid NPR 30,000". */
function Figure({ label, value, tone }: { label: string; value: string; tone?: "due" }) {
  return (
    <p className="flex items-baseline gap-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn("font-semibold tabular-nums", tone === "due" && "text-amber-600")}>{value}</span>
    </p>
  );
}

interface RowActions {
  /** Record payment on the enrollment that holds the fee. */
  pay?: (lead: number, enrollment: number) => void;
  change?: (row: BatchSheetRow) => void;
  /** Repeat in another batch; `home` is the enrollment that holds the seat. */
  repeat?: (row: BatchSheetRow, home: number) => void;
  /** Move the student to another workspace; the seat stays on this sheet. */
  move?: (row: BatchSheetRow) => void;
}

function SheetTable({
  rows,
  info,
  actions,
  money,
  shifts,
  onCall,
  ticks,
  totals = false,
}: {
  rows: BatchSheetRow[];
  info: InfoMap;
  actions: RowActions;
  money: boolean;
  /** The batch runs several shifts: each student's shows. */
  shifts: boolean;
  onCall: (row: BatchSheetRow) => void;
  /** Row checkboxes for the bulk bar (by enrollment); the header box ticks this section. */
  ticks?: Ticks<number>;
  totals?: boolean;
}) {
  if (rows.length === 0) {
    return (
      <div className="text-muted-foreground rounded-xl border border-dashed py-10 text-center text-sm">
        No students.
      </div>
    );
  }
  const hasActions = !!(actions.pay || actions.change || actions.repeat || actions.move);
  const th = "bg-muted/70 text-muted-foreground px-3 py-2.5 text-left text-xs font-semibold whitespace-nowrap";
  const td = "px-3 py-2.5 align-top";
  return (
    <div className="bg-card overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[72rem] border-collapse text-sm">
        <thead className="sticky top-0 z-10">
          <tr className="border-b">
            {ticks && (
              <th className={cn(th, "w-10")}>
                <TickAllBox ticks={ticks} ids={rows.map((r) => r.enrollment)} label="Tick everyone in this table" />
              </th>
            )}
            <th className={cn(th, "w-10 text-center")}>S.N</th>
            <th className={th}>Name</th>
            <th className={th}>Phone</th>
            <th className={th}>Email</th>
            {money && (
              <>
                <th className={cn(th, "text-right")}>Full amount</th>
                <th className={cn(th, "text-right")}>One time discount</th>
                <th className={cn(th, "text-right")}>Additional discount</th>
                <th className={cn(th, "text-right")}>Paid</th>
                <th className={cn(th, "text-right")}>Remaining</th>
                <th className={th}>Paid status</th>
              </>
            )}
            <th className={th}>Address</th>
            <th className={th}>Online / Office</th>
            <th className={cn(th, "min-w-[16rem]")}>Feedback</th>
            <th className={th}>Last updated</th>
            {hasActions && <th className={th} aria-label="Actions" />}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const it = info.get(r.enrollment);
            const isOtj = it?.join_type === "otj";
            const isRepeat = !!it?.is_repeat;
            const m = moneyOf(r, it);
            const home = it?.home_enrollment ?? r.enrollment;
            return (
            <tr
              key={r.enrollment}
              className="hover:bg-muted/40 data-[state=selected]:bg-muted border-b last:border-b-0"
              data-state={ticks?.has(r.enrollment) ? "selected" : undefined}
            >
              {ticks && (
                <td className={td}>
                  <TickBox ticks={ticks} id={r.enrollment} label={`Tick ${r.name}`} />
                </td>
              )}
              <td className={cn(td, "text-muted-foreground text-center")}>{i + 1}</td>
              <td className={cn(td, "min-w-[11rem]")}>
                <Link to={`/enrollments/${r.enrollment}`} className="font-medium hover:underline">
                  {r.name}
                </Link>
                <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1 text-xs">
                  {r.student_id && <span className="font-mono">{r.student_id}</span>}
                  {shifts && r.shift_name && <Badge variant="outline">{r.shift_name}</Badge>}
                  {it?.join_type && <JoinBadge joinType={it.join_type} />}
                  {isRepeat && <RepeatBadge />}
                  {r.from_batch_name && (
                    <Badge variant="warning">{it?.moved_in ? "Moved in from" : "From"} {r.from_batch_name}</Badge>
                  )}
                  {isRepeat && it?.ledger_repeat && <span>Enrolled before the CRM</span>}
                  {isRepeat && !it?.ledger_repeat && it?.home_batch_name && (
                    <Link to={`/enrollments/${home}`} className="hover:underline">
                      Fee on {it.home_batch_name}
                    </Link>
                  )}
                  {!isRepeat && it?.moved_in && r.money_batch_name && <span>Fee on {r.money_batch_name}</span>}
                </div>
              </td>
              <td className={cn(td, "whitespace-nowrap")}>
                {r.phone ? (
                  <a href={telHref(r.phone)} className="hover:underline">
                    {formatPhone(r.phone)}
                  </a>
                ) : (
                  "—"
                )}
              </td>
              <td className={cn(td, "max-w-[14rem] truncate")} title={r.email ?? undefined}>
                {r.email || "—"}
              </td>
              {money && isOtj && (
                <td className={cn(td, "text-muted-foreground")} colSpan={6}>
                  Paid by partner
                </td>
              )}
              {money && !isOtj && (
                <>
                  <td className={cn(td, "text-right")}>{isRepeat ? "—" : npr(r.listed_fee)}</td>
                  <td className={cn(td, "text-right")}>{isRepeat ? "—" : npr(r.standard_discount)}</td>
                  <td className={cn(td, "text-right")}>{isRepeat ? "—" : npr(r.additional_discount)}</td>
                  <td className={cn(td, "text-right font-medium")}>
                    {npr(m.paid)}
                    {m.credit > 0 && (
                      <div className="text-muted-foreground text-xs font-normal">
                        {formatNPR(m.credit)} on {it?.credit_from_course ?? "earlier course"}
                      </div>
                    )}
                  </td>
                  <td
                    className={cn(
                      td,
                      "text-right font-medium",
                      m.left > 0 && "text-amber-700",
                    )}
                  >
                    {npr(m.left)}
                  </td>
                  <td className={td}>
                    {!isRepeat && r.paid_status && (
                      <span
                        className={cn(
                          "inline-flex rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
                          STATUS_STYLE[r.paid_status].pill,
                        )}
                      >
                        {r.paid_status_display}
                      </span>
                    )}
                  </td>
                </>
              )}
              <td className={cn(td, "max-w-[12rem]")}>{r.address || "—"}</td>
              <td className={td}>{r.mode || "—"}</td>
              <td className={td}>
                <div className="flex items-start gap-1.5">
                  <p className="line-clamp-2 min-w-0 flex-1" title={r.note || undefined}>
                    {r.note || <span className="text-muted-foreground">—</span>}
                  </p>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 shrink-0"
                    title="Log call"
                    aria-label={`Log call with ${r.name}`}
                    onClick={() => onCall(r)}
                  >
                    <PhoneCall className="size-3.5" />
                  </Button>
                </div>
              </td>
              <td className={cn(td, "text-muted-foreground whitespace-nowrap")}>
                {r.note_at ? formatDate(r.note_at) : "—"}
                {r.note_by && <div className="text-xs">{r.note_by}</div>}
              </td>
              {hasActions && (
                <td className={cn(td, "whitespace-nowrap")}>
                  <div className="flex items-center justify-end gap-1">
                    {actions.pay && !isOtj && !it?.ledger_repeat && m.left > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7"
                        onClick={() => actions.pay?.(r.lead, home)}
                      >
                        <Receipt /> Record payment
                      </Button>
                    )}
                    {(actions.change || (actions.repeat && !isOtj) || actions.move) && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="icon" variant="ghost" className="size-7" aria-label={`Actions for ${r.name}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          {actions.change && (
                            <DropdownMenuItem onSelect={() => actions.change?.(r)}>
                              <Shuffle className="size-4" /> Change batch or course
                            </DropdownMenuItem>
                          )}
                          {actions.repeat && !isOtj && (
                            <DropdownMenuItem onSelect={() => actions.repeat?.(r, home)}>
                              <Repeat className="size-4" /> Repeat this batch
                            </DropdownMenuItem>
                          )}
                          {actions.move && (
                            <DropdownMenuItem onSelect={() => actions.move?.(r)}>
                              <ArrowRightLeft className="size-4" /> Move to another workspace
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </td>
              )}
            </tr>
            );
          })}
        </tbody>
        {totals && money && rows.length > 1 && (
          <tfoot>
            <tr className="bg-muted/50 border-t font-semibold">
              {ticks && <td className={td} />}
              <td className={td} />
              <td className={td} colSpan={3}>
                Total
              </td>
              <td className={td} colSpan={3} />
              <td className={cn(td, "text-right")}>{npr(sum(rows, info, "paid"))}</td>
              <td className={cn(td, "text-right")}>{npr(sum(rows, info, "left"))}</td>
              <td className={td} colSpan={hasActions ? 6 : 5} />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
