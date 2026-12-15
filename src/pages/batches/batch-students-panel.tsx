import { useState } from "react";
import { Link } from "react-router-dom";
import { Chip } from "@/components/chips";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/auth";
import { useBatchPending, useBatchStudents } from "@/hooks/use-batches";
import { formatDate, formatNPR, formatPhone } from "@/lib/leads-format";
import type { BatchStudentRow, CourseBatchShift } from "@/types";
import type { ApiEnrollmentListRow } from "@/types/leads-api";

/** How the student came into this batch: joined, moved from A, or resumed. */
function HowBadge({ row }: { row: BatchStudentRow }) {
  if (row.how === "move") {
    return <Badge variant="warning">Moved from {row.from_batch_name ?? "another batch"}</Badge>;
  }
  if (row.how === "resume") return <Badge variant="outline">Resumed</Badge>;
  return <Badge variant="secondary">Joined</Badge>;
}

function StudentRow({ row, paused = false, showShift = false }: { row: BatchStudentRow; paused?: boolean; showShift?: boolean }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <Link to={`/enrollments/${row.enrollment}`} className="font-medium hover:underline">
          {row.name}
        </Link>
        <p className="text-muted-foreground text-xs">
          {row.student_id ? <span className="font-mono">{row.student_id}</span> : "—"}
          {row.phone ? ` · ${formatPhone(row.phone)}` : ""}
          {row.moved_in && row.money_batch_name ? ` · Fees on ${row.money_batch_name}` : ""}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1">
        <div className="flex flex-wrap justify-end gap-1">
          {showShift && row.shift_name && <Badge variant="outline">{row.shift_name}</Badge>}
          {paused ? <Badge variant="outline">Paused</Badge> : <HowBadge row={row} />}
        </div>
        <span className="text-muted-foreground text-xs">
          {formatDate(row.since ?? undefined)}
        </span>
      </div>
    </li>
  );
}

/** A student who moved from this batch to another: where to, when, and where they are now. */
function MovedOutRow({ row, batchId }: { row: BatchStudentRow; batchId: number }) {
  const elsewhere =
    row.seat_state === "paused"
      ? "Now paused"
      : row.seat_state === "none"
        ? "Not in a batch now"
        : row.now_batch != null && row.now_batch !== row.to_batch
          ? `Now in ${row.now_batch_name ?? "another batch"}`
          : null;
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <Link to={`/enrollments/${row.enrollment}`} className="font-medium hover:underline">
          {row.name}
        </Link>
        <p className="text-muted-foreground text-xs">
          {row.student_id ? <span className="font-mono">{row.student_id}</span> : "—"}
          {row.phone ? ` · ${formatPhone(row.phone)}` : ""}
          {row.money_batch !== batchId && row.money_batch_name
            ? ` · Fees on ${row.money_batch_name}`
            : ""}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1">
        <Badge variant="warning">Moved to {row.to_batch_name ?? "another batch"}</Badge>
        <span className="text-muted-foreground text-xs">
          {formatDate(row.since ?? undefined)}
          {elsewhere ? ` · ${elsewhere}` : ""}
        </span>
      </div>
    </li>
  );
}

function PendingRow({ row }: { row: ApiEnrollmentListRow }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <Link to={`/enrollments/${row.id}`} className="font-medium hover:underline">
          {row.lead_name}
        </Link>
        <p className="text-muted-foreground text-xs">
          {formatNPR(Number(row.agreed_amount))} · {formatDate(row.enrollment_date ?? undefined)}
        </p>
      </div>
      <Badge variant="warning">Pending</Badge>
    </li>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-sm font-semibold">
        {title} ({count})
      </h3>
      {children}
    </section>
  );
}

/**
 * The students in a batch, pending enrollments waiting for a seat, the ones
 * paused from it, and the ones who moved out (their fees stay on this batch).
 */
export function BatchStudentsPanel({
  batchId,
  shifts = [],
  extrasOnly = false,
}: {
  batchId: number;
  shifts?: CourseBatchShift[];
  /** Only Pending and Moved out (the batch sheet shows who sits in it and who is paused). */
  extrasOnly?: boolean;
}) {
  const { data, isLoading } = useBatchStudents(batchId);
  const [shift, setShift] = useState<number | "all">("all");
  const manyShifts = shifts.length > 1;
  const { hasPerm } = useAuth();
  const pendingQ = useBatchPending(batchId, hasPerm("lead.view_enrollment"));
  const allSeated = data?.seated ?? [];
  const seated = shift === "all" ? allSeated : allSeated.filter((r) => r.shift === shift);
  const paused = data?.paused ?? [];
  const movedOut = data?.moved_out ?? [];
  const pending = pendingQ.data?.results ?? [];

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {manyShifts && !extrasOnly && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Shift">
          <Chip active={shift === "all"} onClick={() => setShift("all")}>
            All <span className="tabular-nums">{allSeated.length}</span>
          </Chip>
          {shifts.map((s) => (
            <Chip key={s.id} active={shift === s.id} onClick={() => setShift(s.id)}>
              {s.name} <span className="tabular-nums">{allSeated.filter((r) => r.shift === s.id).length}</span>
            </Chip>
          ))}
        </div>
      )}
      {!extrasOnly && (
        <Section title="Students" count={seated.length}>
          {seated.length ? (
            <ul className="divide-border divide-y">
              {seated.map((r) => (
                <StudentRow key={r.enrollment} row={r} showShift={manyShifts} />
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground py-3 text-sm">No students.</p>
          )}
        </Section>
      )}
      {pending.length > 0 && (
        <Section title="Pending" count={pending.length}>
          <ul className="divide-border divide-y">
            {pending.map((r) => (
              <PendingRow key={r.id} row={r} />
            ))}
          </ul>
        </Section>
      )}
      {paused.length > 0 && !extrasOnly && (
        <Section title="Paused" count={paused.length}>
          <ul className="divide-border divide-y">
            {paused.map((r) => (
              <StudentRow key={r.enrollment} row={r} paused />
            ))}
          </ul>
        </Section>
      )}
      {movedOut.length > 0 && (
        <Section title="Moved out" count={movedOut.length}>
          <ul className="divide-border divide-y">
            {movedOut.map((r) => (
              <MovedOutRow key={r.enrollment} row={r} batchId={batchId} />
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
