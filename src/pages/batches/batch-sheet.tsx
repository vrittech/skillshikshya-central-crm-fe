import { Download, PhoneCall, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Chip } from "@/components/chips";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useBatchSheet } from "@/hooks/use-batches";
import { saveCsv } from "@/lib/download";
import { formatDate, formatPhone } from "@/lib/leads-format";
import { telHref } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { LogCallDialog } from "@/pages/leads/components/log-call-dialog";
import type { BatchSheetRow, CourseBatch, SheetPaidStatus } from "@/types";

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

function sum(rows: BatchSheetRow[], key: "paid" | "left") {
  return rows.reduce((total, r) => total + Number(r[key] ?? 0), 0);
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
  const money = !!sheet?.sees_money;
  const shifts = (batch.shifts?.length ?? 0) > 1;

  const keep = useMemo(() => {
    const wanted = search.trim().toLowerCase();
    return (r: BatchSheetRow) =>
      (status === "all" || r.paid_status === status) &&
      (!owing || Number(r.left ?? 0) > 0) &&
      (!wanted || [r.name, r.phone, r.email, r.student_id].some((v) => v?.toLowerCase().includes(wanted)));
  }, [search, status, owing]);

  if (sheetQ.isLoading || !sheet) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  const students = sheet.students.filter(keep);
  const repeat = sheet.repeat.filter(keep);
  const paused = sheet.paused.filter(keep);
  const byStatus = sheet.totals.by_status;
  const count = sheet.totals.count;
  const label = batch.batch_number ? `Batch ${batch.batch_number}` : (batch.code ?? batch.name);

  function download() {
    const head = ["S.N", "Name", "Phone", "Email"];
    if (money) head.push("Full Amount", "One time Discount", "Additional Discount", "Paid Amount", "Remaining Amount", "Paid Status");
    head.push("Address", "Online / Office", "Feedback", "Last updated");
    const line = (r: BatchSheetRow, i: number) => [
      i + 1, r.name, r.phone, r.email,
      ...(money
        ? [Number(r.listed_fee ?? 0), Number(r.standard_discount ?? 0), Number(r.additional_discount ?? 0),
           Number(r.paid ?? 0), Number(r.left ?? 0), r.paid_status_display]
        : []),
      r.address, r.mode, r.note, r.note_at ? formatDate(r.note_at) : "",
    ];
    const rows = [head, ...students.map(line)];
    if (repeat.length) rows.push([], ["Batch repeat"], ...repeat.map(line));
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

      <SheetTable rows={students} money={money} shifts={shifts} onCall={setCalling} totals />

      {repeat.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">
            Batch repeat <span className="text-muted-foreground font-normal">({repeat.length})</span>
          </h3>
          <SheetTable rows={repeat} money={money} shifts={shifts} onCall={setCalling} />
        </section>
      )}
      {paused.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">
            Paused <span className="text-muted-foreground font-normal">({paused.length})</span>
          </h3>
          <SheetTable rows={paused} money={money} shifts={shifts} onCall={setCalling} />
        </section>
      )}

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

function SheetTable({
  rows,
  money,
  shifts,
  onCall,
  totals = false,
}: {
  rows: BatchSheetRow[];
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
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.enrollment} className="hover:bg-muted/40 border-b last:border-b-0">
              <td className={cn(td, "text-muted-foreground text-center")}>{i + 1}</td>
              <td className={cn(td, "min-w-[11rem]")}>
                <Link to={`/enrollments/${r.enrollment}`} className="font-medium hover:underline">
                  {r.name}
                </Link>
                <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1 text-xs">
                  {r.student_id && <span className="font-mono">{r.student_id}</span>}
                  {shifts && r.shift_name && <Badge variant="outline">{r.shift_name}</Badge>}
                  {r.from_batch_name && <Badge variant="warning">From {r.from_batch_name}</Badge>}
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
              {money && (
                <>
                  <td className={cn(td, "text-right")}>{npr(r.listed_fee)}</td>
                  <td className={cn(td, "text-right")}>{npr(r.standard_discount)}</td>
                  <td className={cn(td, "text-right")}>{npr(r.additional_discount)}</td>
                  <td className={cn(td, "text-right font-medium")}>{npr(r.paid)}</td>
                  <td
                    className={cn(
                      td,
                      "text-right font-medium",
                      Number(r.left ?? 0) > 0 && "text-amber-700",
                    )}
                  >
                    {npr(r.left)}
                  </td>
                  <td className={td}>
                    {r.paid_status && (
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
            </tr>
          ))}
        </tbody>
        {totals && money && rows.length > 1 && (
          <tfoot>
            <tr className="bg-muted/50 border-t font-semibold">
              <td className={td} />
              <td className={td} colSpan={3}>
                Total
              </td>
              <td className={td} colSpan={3} />
              <td className={cn(td, "text-right")}>{npr(sum(rows, "paid"))}</td>
              <td className={cn(td, "text-right")}>{npr(sum(rows, "left"))}</td>
              <td className={td} colSpan={5} />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
