import { ArrowLeft, Award, PencilLine, UserPlus } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { ReasonDialog } from "@/components/reason-dialog";
import { useCourseBatch } from "@/hooks/use-batches";
import { useShiftCompletion } from "@/hooks/use-certificates";
import { formatDate } from "@/lib/leads-format";
import { batchShift, shiftLabel } from "@/lib/time-slots";
import type { CourseBatch, CourseBatchShift } from "@/types";
import { BatchAttendancePanel } from "./batch-attendance-panel";
import { BatchCertificatesPanel } from "./batch-certificates-panel";
import { BatchCloseDialog } from "./batch-close-dialog";
import { BatchMoneyPanel } from "./batch-money-panel";
import { BatchStudentsPanel } from "./batch-students-panel";
import { CourseBatchDialog } from "./course-batch-dialog";
import { AddStudentToBatchDialog } from "../students/student-courses";
import { STATUS_BADGE } from "./status";

/** The batch's shifts, each with its students, and Mark complete / Reopen on each. */
function BatchShiftsList({
  batch,
  canChange,
}: {
  batch: CourseBatch;
  canChange: boolean;
}) {
  const [acting, setActing] = useState<{
    shift: CourseBatchShift;
    action: "complete" | "reopen";
  } | null>(null);
  const run = useShiftCompletion();
  const open = canChange && batch.status !== "closed";
  return (
    <div className="space-y-2">
      <p className="text-sm text-neutral-500">Shifts</p>
      <div className="divide-y rounded-lg border">
        {(batch.shifts ?? []).map((s) => (
          <div
            key={s.id}
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
          >
            <div className="flex items-center gap-2">
              <span className="font-medium">{shiftLabel(s)}</span>
              {s.completed_at && <Badge variant="secondary">Completed</Badge>}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-muted-foreground text-sm tabular-nums">
                {s.students} {s.students === 1 ? "student" : "students"}
              </span>
              {open &&
                (s.completed_at ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActing({ shift: s, action: "reopen" })}
                  >
                    Reopen
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActing({ shift: s, action: "complete" })}
                  >
                    <Award /> Mark complete
                  </Button>
                ))}
            </div>
          </div>
        ))}
      </div>
      <ReasonDialog
        open={acting != null}
        onClose={() => setActing(null)}
        title={
          acting?.action === "reopen" ? "Reopen shift" : "Mark shift complete"
        }
        description={
          acting
            ? acting.action === "complete"
              ? `${acting.shift.name} · ${acting.shift.studying} ${acting.shift.studying === 1 ? "student gets" : "students get"} a certificate`
              : `${acting.shift.name} · certificates are cancelled`
            : undefined
        }
        confirmLabel={acting?.action === "reopen" ? "Reopen" : "Mark complete"}
        destructive={acting?.action === "reopen"}
        pending={run.isPending}
        onConfirm={(reason) =>
          acting &&
          run.mutate(
            {
              batchId: batch.id,
              shiftId: acting.shift.id,
              action: acting.action,
              reason,
            },
            { onSuccess: () => setActing(null) },
          )
        }
      />
    </div>
  );
}

function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-sm text-neutral-500">{label}</p>
      <div className="mt-1 text-sm font-medium">{children}</div>
    </div>
  );
}

function Seats({ batch }: { batch: CourseBatch }) {
  const taken = batch.seats_taken ?? 0;
  const full = batch.capacity != null && batch.seats_left === 0;
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      {batch.capacity == null ? taken : `${taken} / ${batch.capacity}`}
      {batch.capacity == null && <Badge variant="warning">No seats set</Badge>}
      {full && <Badge variant="warning">Full</Badge>}
    </span>
  );
}

export default function BatchDetailPage() {
  const { id } = useParams();
  const { hasPerm } = useAuth();
  const {
    data: batch,
    isLoading,
    isError,
  } = useCourseBatch(id ? Number(id) : null);
  const [editing, setEditing] = useState(false);
  const canChange = hasPerm("course.change_coursebatch");
  const seesAttendance = hasPerm("student.view_attendance");
  const seesMoney = hasPerm("course.view_batchcost");
  const seesCertificates = hasPerm("lead.view_enrollment");
  const [completing, setCompleting] = useState(false);
  const [adding, setAdding] = useState(false);
  const { can } = useRole();
  const canAdd = can("enrollment.create") && hasPerm("student.view_student");
  const back = (
    <Link
      to="/batches"
      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
    >
      <ArrowLeft className="size-4" /> Back to batches
    </Link>
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !batch) {
    return (
      <div className="space-y-6">
        {back}
        <div className="flex min-h-[40dvh] items-center justify-center">
          <h1 className="text-xl font-semibold">Batch not found</h1>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {back}

      <Card className="gap-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-general-sans text-sm text-neutral-500">
              {batch.code ?? batch.coursebatch_id}
            </p>
            <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">
              {batch.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Badge variant={STATUS_BADGE[batch.status] ?? "outline"}>
                {batch.status_display ?? batch.status}
              </Badge>
              {!batch.is_active && <Badge variant="secondary">Inactive</Badge>}
            </div>
          </div>
          {(canChange || canAdd) && (
            <div className="flex flex-wrap gap-2">
              {canAdd && batch.status !== "closed" && (
                <Button variant="brand" onClick={() => setAdding(true)}>
                  <UserPlus /> Add student
                </Button>
              )}
              {canChange && batch.status !== "closed" && (
                <Button variant="outline" onClick={() => setCompleting(true)}>
                  <Award /> Mark batch complete
                </Button>
              )}
              {canChange && (
                <Button variant="outline" onClick={() => setEditing(true)}>
                  <PencilLine /> Edit
                </Button>
              )}
            </div>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <Fact label="Course">{batch.course_name ?? "—"}</Fact>
          {(batch.shifts?.length ?? 0) <= 1 && (
            <Fact label="Shift">{batchShift(batch) ?? "—"}</Fact>
          )}
          <Fact label="Starts">
            {batch.start_date ? formatDate(batch.start_date) : "—"}
          </Fact>
          <Fact label="Ends">
            {batch.end_date ? formatDate(batch.end_date) : "—"}
          </Fact>
          <Fact label="Mode">{batch.mode_display ?? batch.mode}</Fact>
          <Fact label="Seats">
            <Seats batch={batch} />
          </Fact>
          <Fact label="Free seats">
            {batch.capacity == null ? "—" : (batch.seats_left ?? 0)}
          </Fact>
          <Fact label="Pending">{batch.waiting_count ?? 0}</Fact>
          <Fact label="Trainer">{batch.trainer || "—"}</Fact>
        </div>
        {(batch.shifts?.length ?? 0) > 1 && (
          <BatchShiftsList batch={batch} canChange={canChange} />
        )}
      </Card>

      <Card className="gap-0 overflow-hidden py-0">
        <Tabs defaultValue="students">
          <TabsList className="h-auto w-full justify-start gap-1 rounded-none border-b bg-transparent p-2">
            <TabsTrigger value="students">Students</TabsTrigger>
            {seesAttendance && (
              <TabsTrigger value="attendance">Attendance</TabsTrigger>
            )}
            {seesMoney && <TabsTrigger value="money">Money</TabsTrigger>}
            {seesCertificates && (
              <TabsTrigger value="certificates">Certificates</TabsTrigger>
            )}
          </TabsList>
          <div className="p-5">
            <TabsContent value="students">
              <BatchStudentsPanel
                batchId={batch.id}
                shifts={batch.shifts ?? []}
              />
            </TabsContent>
            {seesAttendance && (
              <TabsContent value="attendance">
                <BatchAttendancePanel
                  batch={batch}
                  canMark={hasPerm("student.add_attendance")}
                  canChange={hasPerm("student.change_attendance")}
                />
              </TabsContent>
            )}
            {seesCertificates && (
              <TabsContent value="certificates">
                <BatchCertificatesPanel
                  batchId={batch.id}
                  canSend={hasPerm("lead.change_enrollment")}
                />
              </TabsContent>
            )}
            {seesMoney && (
              <TabsContent value="money">
                <BatchMoneyPanel
                  batch={batch}
                  canAddCost={hasPerm("course.add_batchcost")}
                  canVoidCost={hasPerm("course.change_batchcost")}
                  canClose={canChange}
                />
              </TabsContent>
            )}
          </div>
        </Tabs>
      </Card>

      <AddStudentToBatchDialog
        batch={batch}
        open={adding}
        onClose={() => setAdding(false)}
      />
      <CourseBatchDialog
        open={editing}
        onClose={() => setEditing(false)}
        courseBatch={batch}
      />
      <BatchCloseDialog
        batch={batch}
        open={completing}
        onClose={() => setCompleting(false)}
        title="Mark batch complete"
      />
    </div>
  );
}
