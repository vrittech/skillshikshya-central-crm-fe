import { MoreHorizontal, Plus, Repeat, Shuffle } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { JoinBadge, RepeatBadge } from "@/components/join-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import { useLeadEnrollments } from "@/hooks/use-leads";
import { useStudents } from "@/hooks/use-students";
import { formatNPR } from "@/lib/leads-format";
import { canSit, seatText } from "@/lib/seats";
import type { CourseBatch } from "@/types";
import type {
  ApiEnrollment,
  ApiSeatAction,
  ApiStudent,
} from "@/types/leads-api";
import { ChangeDialog } from "../leads/components/change-dialog";
import { EnrollDialog } from "../leads/components/enroll-dialog";
import { RepeatDialog } from "../leads/components/repeat-dialog";
import { SeatDialog, SeatMenuItems } from "../leads/components/seat-actions";

/** The student's enrollments (a lead's other enrollments are someone else's). */
function mine(enrollments: ApiEnrollment[], studentId: number) {
  return enrollments.filter(
    (e) => e.student == null || e.student === studentId,
  );
}

/** The student's courses and batches, with Change batch on each and Add to batch. */
export function StudentCourses({ student }: { student: ApiStudent }) {
  const { can } = useRole();
  const canManage = can("enrollment.manage");
  const { enrollments, isLoading } = useLeadEnrollments(
    student.lead ?? undefined,
  );
  const rows = mine(enrollments, student.id);
  const [adding, setAdding] = useState(false);
  const [seat, setSeat] = useState<{
    enrollment: ApiEnrollment;
    action: ApiSeatAction;
  } | null>(null);
  const [other, setOther] = useState<{
    enrollment: ApiEnrollment;
    kind: "change" | "repeat";
  } | null>(null);
  const leadId = student.lead ?? undefined;

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">Courses</p>
        {can("enrollment.create") && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus /> Add to batch
          </Button>
        )}
      </div>
      {isLoading ? (
        <Skeleton className="h-14 w-full rounded-xl" />
      ) : rows.length ? (
        <ul className="divide-border divide-y rounded-xl border">
          {rows.map((e) => (
            <li
              key={e.id}
              className="flex items-center justify-between gap-2 px-3 py-2.5"
            >
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Link
                    to={`/enrollments/${e.id}`}
                    className="truncate text-sm font-medium hover:underline"
                  >
                    {e.course_name ?? "Course"}
                  </Link>
                  <JoinBadge joinType={e.join_type} />
                  {e.is_repeat && <RepeatBadge />}
                </div>
                <p className="text-muted-foreground truncate text-xs">
                  {seatText(e)}
                  {e.seat_state === "seated" && e.shift_name
                    ? ` · ${e.shift_name}`
                    : ""}
                  {e.is_repeat && e.repeat_of_batch_name
                    ? ` · Fee on ${e.repeat_of_batch_name}`
                    : ""}
                  {e.changed_to ? ` · Changed to ${e.changed_to.course_name}` : ""}
                  {e.changed_from_course_name && Number(e.credits_total ?? 0) > 0
                    ? ` · ${formatNPR(Number(e.credits_total))} paid on ${e.changed_from_course_name}`
                    : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge variant="secondary" className="capitalize">
                  {e.status.replace(/_/g, " ")}
                </Badge>
                {canManage && canSit(e) && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        size="icon"
                        variant="outline"
                        className="size-8"
                        aria-label="Batch actions"
                      >
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      {leadId != null && (
                        <>
                          <DropdownMenuItem
                            onSelect={() => setOther({ enrollment: e, kind: "change" })}
                          >
                            <Shuffle className="size-4" /> Change batch or course
                          </DropdownMenuItem>
                          {!e.is_repeat && (
                            <DropdownMenuItem
                              onSelect={() => setOther({ enrollment: e, kind: "repeat" })}
                            >
                              <Repeat className="size-4" /> Repeat in another batch
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                        </>
                      )}
                      <SeatMenuItems
                        enrollment={e}
                        onAction={(action) =>
                          setSeat({ enrollment: e, action })
                        }
                      />
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground py-3 text-sm">
          Not in any batch yet.
        </p>
      )}

      <EnrollDialog
        open={adding}
        onClose={() => setAdding(false)}
        leadId={student.lead ?? undefined}
        studentId={student.lead == null ? student.id : undefined}
        leadName={student.full_name}
        converted
        title="Add to batch"
      />
      {seat && (
        <SeatDialog
          leadId={student.lead ?? undefined}
          enrollment={seat.enrollment}
          action={seat.action}
          onClose={() => setSeat(null)}
        />
      )}
      {other && (
        <ChangeDialog
          leadId={leadId}
          enrollment={other.enrollment}
          open={other.kind === "change"}
          onClose={() => setOther(null)}
        />
      )}
      {other && (
        <RepeatDialog
          leadId={leadId}
          enrollment={other.enrollment}
          open={other.kind === "repeat"}
          onClose={() => setOther(null)}
        />
      )}
    </div>
  );
}

/**
 * Add a student to this batch from the batch page. A student already in the
 * course moves here (or joins, or resumes); anyone else enrolls with the fee.
 */
export function AddStudentToBatchDialog({
  batch,
  open,
  onClose,
}: {
  batch: CourseBatch;
  open: boolean;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState("");
  const [step, setStep] = useState<"pick" | "enroll" | "seat" | "repeat">(
    "pick",
  );
  // The box debounces what is typed.
  const studentsQ = useStudents({ search: search || undefined, page_size: 20 });
  const students = studentsQ.data?.results ?? [];
  // Kept once picked, so a new search doesn't drop it.
  const [student, setStudent] = useState<ApiStudent | null>(null);
  const { enrollments, isLoading } = useLeadEnrollments(
    student?.lead ?? undefined,
  );
  const ownRows = student ? mine(enrollments, student.id) : [];
  // Still studying it (the first enrollment, not a repeat seat); someone who
  // finished the course enrolls again or repeats.
  const inCourse = ownRows.find(
    (e) =>
      e.course === batch.course &&
      !e.is_repeat &&
      (e.status === "confirmed" || e.status === "active"),
  );
  const alreadyHere = ownRows.some(
    (e) =>
      e.course === batch.course &&
      canSit(e) &&
      e.seat_state === "seated" &&
      e.current_batch === batch.id,
  );
  const seatAction: ApiSeatAction | null = !inCourse
    ? null
    : inCourse.seat_state === "seated"
      ? "move"
      : inCourse.seat_state === "paused"
        ? "resume"
        : "join";

  function close() {
    setSearch("");
    setPicked("");
    setStudent(null);
    setStep("pick");
    onClose();
  }

  const checking = student?.lead != null && isLoading;
  const next = inCourse ? (alreadyHere ? null : "seat") : "enroll";

  return (
    <>
      <Dialog
        open={open && step === "pick"}
        onOpenChange={(o) => !o && close()}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add student</DialogTitle>
            <DialogDescription>{batch.name}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 py-1">
            <Label required>Student</Label>
            <Combobox
              value={picked}
              onChange={(v) => {
                setPicked(v);
                setStudent(students.find((s) => String(s.id) === v) ?? null);
              }}
              onSearchChange={setSearch}
              options={students.map((s) => ({
                value: String(s.id),
                label: [s.full_name, s.phone, s.student_id]
                  .filter(Boolean)
                  .join(" · "),
              }))}
              loading={studentsQ.isFetching && !!search}
              placeholder="Search students by name or phone…"
              searchPlaceholder="Type to search…"
              emptyText="No students match."
              selectedLabel={
                student
                  ? [student.full_name, student.phone]
                      .filter(Boolean)
                      .join(" · ")
                  : undefined
              }
            />
            {alreadyHere && (
              <p className="text-muted-foreground text-xs">
                Already in this batch.
              </p>
            )}
            {inCourse && !alreadyHere && (
              <p className="text-muted-foreground text-xs">
                {seatText(inCourse)}. Move them here, or keep that seat and add
                a repeat seat here. The fees stay where they are either way.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            {inCourse && !alreadyHere && student?.lead != null && (
              <Button variant="outline" onClick={() => setStep("repeat")}>
                <Repeat /> Repeat here
              </Button>
            )}
            <Button
              variant="brand"
              disabled={!student || checking || next == null}
              loading={checking}
              onClick={() => next && setStep(next)}
            >
              {next === "seat" ? "Move here" : "Next"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {student && (
        <EnrollDialog
          open={open && step === "enroll"}
          onClose={close}
          leadId={student.lead ?? undefined}
          studentId={student.lead == null ? student.id : undefined}
          leadName={student.full_name}
          converted
          courseId={batch.course}
          batchId={batch.id}
          title="Add to batch"
        />
      )}
      {student && inCourse && open && step === "seat" && (
        <SeatDialog
          leadId={student.lead ?? undefined}
          enrollment={inCourse}
          action={seatAction}
          presetBatch={batch.id}
          onClose={close}
        />
      )}
      {student && inCourse && (
        <RepeatDialog
          leadId={student.lead ?? undefined}
          enrollment={inCourse}
          open={open && step === "repeat"}
          presetBatch={batch.id}
          onClose={close}
        />
      )}
    </>
  );
}
