import { ArrowLeft, CalendarDays, Clock, Plus, UserRound } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Chip } from "@/components/chips";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/auth";
import { useCourseBatchSummary, useCourseBatches, useDeleteCourseBatch } from "@/hooks/use-batches";
import { formatDate, formatNPR } from "@/lib/leads-format";
import { batchShift } from "@/lib/time-slots";
import { cn } from "@/lib/utils";
import type { CourseBatch, CourseBatchStatus } from "@/types";
import { ConfirmDelete, RowMenu } from "./batch-bits";
import { CourseBatchDialog } from "./course-batch-dialog";
import { STATUS_BADGE, STATUS_LABEL } from "./status";

const STATUSES: CourseBatchStatus[] = ["running", "upcoming", "closed"];

/** One course's batches as cards: Batches › a course › a batch's sheet. */
export default function CourseBatchesPage() {
  const { courseId } = useParams();
  const id = Number(courseId);
  const navigate = useNavigate();
  const { hasPerm } = useAuth();
  const canAdd = hasPerm("course.add_coursebatch");
  const canChange = hasPerm("course.change_coursebatch");
  const canDelete = hasPerm("course.delete_coursebatch");
  const [status, setStatus] = useState<CourseBatchStatus | "all">("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CourseBatch | null>(null);
  const [deleting, setDeleting] = useState<CourseBatch | null>(null);
  const del = useDeleteCourseBatch();

  const summaryQ = useCourseBatchSummary();
  const course = summaryQ.data?.find((c) => c.id === id);
  const batchesQ = useCourseBatches({ course: id, page_size: 100, ordering: "-start_date" }, Number.isFinite(id));
  const all = batchesQ.data?.results ?? [];
  const shown = status === "all" ? all : all.filter((b) => b.status === status);
  const name = course?.name ?? all[0]?.course_name ?? "Course";

  return (
    <div className="space-y-6">
      <Link
        to="/batches"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Courses
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">{name}</h1>
          {course && (
            <p className="text-muted-foreground mt-1 text-sm">
              {[...course.category_names, formatNPR(Number(course.full_amount))].join(" · ")}
            </p>
          )}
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
            <Plus /> New batch
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Status">
        <Chip active={status === "all"} onClick={() => setStatus("all")}>
          All <span className="tabular-nums">{all.length}</span>
        </Chip>
        {STATUSES.map((s) => (
          <Chip key={s} active={status === s} onClick={() => setStatus(s)}>
            {STATUS_LABEL[s]} <span className="tabular-nums">{all.filter((b) => b.status === s).length}</span>
          </Chip>
        ))}
      </div>

      {batchesQ.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-56 rounded-xl" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="text-muted-foreground rounded-xl border border-dashed py-16 text-center text-sm">
          No batches.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((b) => (
            <BatchCard
              key={b.id}
              batch={b}
              onOpen={() => navigate(`/batches/${b.id}`)}
              onEdit={
                canChange
                  ? () => {
                      setEditing(b);
                      setFormOpen(true);
                    }
                  : undefined
              }
              onDelete={canDelete ? () => setDeleting(b) : undefined}
            />
          ))}
        </div>
      )}

      <CourseBatchDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        courseBatch={editing}
        course={course ? { id: course.id, name: course.name } : null}
      />
      <ConfirmDelete
        name={deleting?.name}
        description="This cannot be undone."
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) del.mutate(deleting.id);
          setDeleting(null);
        }}
      />
    </div>
  );
}

function BatchCard({
  batch: b,
  onOpen,
  onEdit,
  onDelete,
}: {
  batch: CourseBatch;
  onOpen: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const taken = b.seats_taken ?? 0;
  const share = b.capacity ? Math.min(100, Math.round((taken / b.capacity) * 100)) : 0;
  const shift = batchShift(b);
  return (
    <Card
      role="link"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === "Enter" && onOpen()}
      className={cn(
        "focus-visible:ring-ring h-full cursor-pointer gap-4 p-5 transition-all outline-none hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2",
        b.status === "closed" && "bg-muted/30",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-2xl leading-8 font-semibold tracking-[-0.48px] tabular-nums">
            {b.batch_number ? `Batch ${b.batch_number}` : b.coursebatch_id}
          </p>
          <p className="text-muted-foreground truncate text-sm">{b.name}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <Badge variant={STATUS_BADGE[b.status] ?? "outline"}>{STATUS_LABEL[b.status] ?? b.status}</Badge>
          <RowMenu onEdit={onEdit} onDelete={onDelete} />
        </div>
      </div>

      <div className="text-muted-foreground space-y-1.5 text-sm">
        {shift && (
          <p className="flex items-center gap-2">
            <Clock className="size-4 shrink-0" />
            <span className="truncate">{shift}</span>
          </p>
        )}
        <p className="flex items-center gap-2">
          <CalendarDays className="size-4 shrink-0" />
          <span className="truncate">
            {b.start_date ? formatDate(b.start_date) : "No start date"}
            {b.end_date ? ` → ${formatDate(b.end_date)}` : ""}
          </span>
        </p>
        {b.trainer && (
          <p className="flex items-center gap-2">
            <UserRound className="size-4 shrink-0" />
            <span className="truncate">{b.trainer}</span>
          </p>
        )}
      </div>

      <div className="mt-auto space-y-1.5">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium tabular-nums">
            {b.capacity == null ? `${taken} students` : `${taken} / ${b.capacity} seats`}
          </span>
          <span className="text-muted-foreground text-xs">{b.mode_display ?? ""}</span>
        </div>
        {b.capacity != null && (
          <div className="bg-muted h-1.5 overflow-hidden rounded-full">
            <div
              className={cn("h-full rounded-full", share >= 100 ? "bg-amber-500" : "bg-brand")}
              style={{ width: `${share}%` }}
            />
          </div>
        )}
        {!!b.waiting_count && <p className="text-muted-foreground text-xs">{b.waiting_count} pending</p>}
      </div>
    </Card>
  );
}
