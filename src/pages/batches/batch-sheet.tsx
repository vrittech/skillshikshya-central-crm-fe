import { useQuery } from "@tanstack/react-query";
import { Download, MoreHorizontal, PhoneCall, Receipt, Search, Shuffle } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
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
import { useBatchSheet, useBatchStudents } from "@/hooks/use-batches";
import { saveCsv } from "@/lib/download";
import { formatDate, formatNPR, formatPhone } from "@/lib/leads-format";
import { telHref } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { leadsService } from "@/services/leads.service";
import { ChangeDialog } from "@/pages/leads/components/change-dialog";
import { PaymentDialog } from "@/pages/leads/components/enrollment-dialogs";
import { LogCallDialog } from "@/pages/leads/components/log-call-dialog";
import type { BatchSheetRow, BatchStudentRow, CourseBatch, SheetPaidStatus } from "@/types";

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

type Group = "students" | "jrp" | "otj" | "moved_in" | "repeat";

const GROUP_TITLE: Record<Group, string> = {
  students: "Students",
  jrp: "JRP students",
  otj: "OTJ students",
  moved_in: "Moved in · fees on another batch",
  repeat: "Batch repeat",
};

/** The table a seated row belongs in. Without /students/ the sheet's own split is used. */
function groupOf(info: BatchStudentRow | undefined, fromRepeat: boolean): Group {
  if (!info?.section) return fromRepeat ? "repeat" : "students";
  if (info.section === "repeat") return "repeat";
  if (info.section === "otj") return "otj";
  if (info.moved_in) return "moved_in";
  return info.section === "jrp" ? "jrp" : "students";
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
  const [calling, setCalling] = useState<BatchSheetRow | null>(null);
  const [paying, setPaying] = useState<{ lead: number; enrollment: number } | null>(null);
  const [changing, setChanging] = useState<BatchSheetRow | null>(null);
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
  const actions: RowActions = {
    pay: can("payment.record") && money ? (lead, enrollment) => setPaying({ lead, enrollment }) : undefined,
    change: can("enrollment.manage") ? setChanging : undefined,
  };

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

  const groups: Record<Group, BatchSheetRow[]> = { students: [], jrp: [], otj: [], moved_in: [], repeat: [] };
  for (const r of sheet.students.filter(keep)) groups[groupOf(info.get(r.enrollment), false)].push(r);
  for (const r of sheet.repeat.filter(keep)) groups[groupOf(info.get(r.enrollment), true)].push(r);
  const students = groups.students;
  const extraGroups = (["jrp", "otj", "moved_in", "repeat"] as const).filter((g) => groups[g].length > 0);
  const paused = sheet.paused.filter(keep);
  const changedCourse = studentsQ.data?.changed_course ?? [];
  const byStatus = sheet.totals.by_status;
  const count = sheet.totals.count;
  const label = batch.batch_number ? `Batch ${batch.batch_number}` : (batch.code ?? batch.name);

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
    const rows = [head, ...students.map(line)];
    for (const g of extraGroups) rows.push([], [GROUP_TITLE[g]], ...groups[g].map(line));
    saveCsv(rows, `${batch.course_name ?? "Batch"} - ${label}.csv`);
  }

  return (
    <div className="space-y-5">
      <div className={cn("grid gap-3", money ? "sm:grid-cols-3" : "sm:grid-cols-1")}>
        <Tile label="Students" value={String(count)} />
        {money && <Tile label="Total paid" value={`NPR ${npr(sheet.totals.paid)}`} />}
        {money && (
          <Tile
            label="Total remaining"
            value={`NPR ${npr(sheet.totals.left)}`}
            tone={Number(sheet.totals.left ?? 0) > 0 ? "due" : undefined}
          />
        )}
      </div>

      {money && byStatus && count > 0 && (
        <div className="space-y-2">
          <div className="flex h-2.5 overflow-hidden rounded-full">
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
        </div>
      )}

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
      </div>

      {extraGroups.length > 0 && (
        <h3 className="text-sm font-semibold">
          Students <span className="text-muted-foreground font-normal">({students.length})</span>
        </h3>
      )}
      <SheetTable
        rows={students}
        info={info}
        actions={actions}
        money={money}
        shifts={shifts}
        onCall={setCalling}
        totals
      />

      {extraGroups.map((g) => (
        <section key={g} className="space-y-2">
          <h3 className="text-sm font-semibold">
            {GROUP_TITLE[g]} <span className="text-muted-foreground font-normal">({groups[g].length})</span>
          </h3>
          <SheetTable
            rows={groups[g]}
            info={info}
            actions={actions}
            money={money}
            shifts={shifts}
            onCall={setCalling}
            totals={g !== "otj"}
          />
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
            actions={actions}
            money={money}
            shifts={shifts}
            onCall={setCalling}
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

      <PaymentDialog
        open={paying != null}
        onClose={() => setPaying(null)}
        leadId={paying?.lead}
        enrollmentApiId={paying?.enrollment}
      />
      <RowChangeDialog row={changing} onClose={() => setChanging(null)} />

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

function Tile({ label, value, tone }: { label: string; value: string; tone?: "due" }) {
  return (
    <div className="bg-card rounded-xl border px-5 py-4">
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className={cn("mt-1 text-2xl font-semibold", tone === "due" && "text-amber-600")}>{value}</p>
    </div>
  );
}

interface RowActions {
  /** Record payment on the enrollment that holds the fee. */
  pay?: (lead: number, enrollment: number) => void;
  change?: (row: BatchSheetRow) => void;
}

function SheetTable({
  rows,
  info,
  actions,
  money,
  shifts,
  onCall,
  totals = false,
}: {
  rows: BatchSheetRow[];
  info: InfoMap;
  actions: RowActions;
  money: boolean;
  /** The batch runs several shifts: each student's shows. */
  shifts: boolean;
  onCall: (row: BatchSheetRow) => void;
  totals?: boolean;
}) {
  if (rows.length === 0) {
    return (
      <div className="text-muted-foreground rounded-xl border border-dashed py-10 text-center text-sm">
        No students.
      </div>
    );
  }
  const th = "bg-muted/70 text-muted-foreground px-3 py-2.5 text-left text-xs font-semibold whitespace-nowrap";
  const td = "px-3 py-2.5 align-top";
  return (
    <div className="bg-card overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[72rem] border-collapse text-sm">
        <thead className="sticky top-0 z-10">
          <tr className="border-b">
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
            {(actions.pay || actions.change) && <th className={th} aria-label="Actions" />}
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
            <tr key={r.enrollment} className="hover:bg-muted/40 border-b last:border-b-0">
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
                  {r.from_batch_name && <Badge variant="warning">From {r.from_batch_name}</Badge>}
                  {isRepeat && it?.home_batch_name && (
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
              {(actions.pay || actions.change) && (
                <td className={cn(td, "whitespace-nowrap")}>
                  <div className="flex items-center justify-end gap-1">
                    {actions.pay && !isOtj && m.left > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7"
                        onClick={() => actions.pay?.(r.lead, home)}
                      >
                        <Receipt /> Record payment
                      </Button>
                    )}
                    {actions.change && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="icon" variant="ghost" className="size-7" aria-label={`Actions for ${r.name}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          <DropdownMenuItem onSelect={() => actions.change?.(r)}>
                            <Shuffle className="size-4" /> Change batch or course
                          </DropdownMenuItem>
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
              <td className={td} />
              <td className={td} colSpan={3}>
                Total
              </td>
              <td className={td} colSpan={3} />
              <td className={cn(td, "text-right")}>{npr(sum(rows, info, "paid"))}</td>
              <td className={cn(td, "text-right")}>{npr(sum(rows, info, "left"))}</td>
              <td className={td} colSpan={actions.pay || actions.change ? 6 : 5} />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
