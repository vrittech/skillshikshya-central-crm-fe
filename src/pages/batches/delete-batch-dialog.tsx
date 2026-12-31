import { HardDeleteDialog } from "@/components/hard-delete-dialog";
import { useBatchDeleteCheck, useDeleteCourseBatch } from "@/hooks/use-batches";
import { apiErrorMessage } from "@/lib/api";
import type { CourseBatch } from "@/types";

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Delete a course batch with everything of it. Shows what goes (from
 * delete-check) and asks for the batch name before deleting.
 */
export function DeleteBatchDialog({ batch, onClose }: { batch: CourseBatch | null; onClose: () => void }) {
  const checkQ = useBatchDeleteCheck(batch?.id ?? null);
  const check = checkQ.data?.batch === batch?.id ? checkQ.data : undefined;
  const del = useDeleteCourseBatch();

  return (
    <HardDeleteDialog
      open={batch != null}
      onClose={onClose}
      title={`Delete ${batch?.name ?? "batch"}?`}
      subtitle={batch?.course_name}
      warning={
        <>
          <span className="text-destructive font-medium">
            Students, payments, certificates, enrollments and placements of this batch will all be deleted.
          </span>{" "}
          So will its invoices, money entries, due dates, history, costs and mentor payments.
        </>
      }
      countsLoading={checkQ.isLoading}
      countsError={checkQ.isError ? apiErrorMessage(checkQ.error, "Could not check what this batch holds.") : null}
      counts={
        check && [
          { label: "Students", value: check.students },
          { label: "Enrollments", value: check.enrollments },
          { label: "Payments", value: check.payments },
          { label: "Certificates", value: check.certificates },
          { label: "Placements", value: check.placements },
          { label: "Invoices", value: check.invoices },
          { label: "Money entries", value: check.money_entries },
          { label: "Batch costs", value: check.costs },
          ...(check.mentor_payments != null ? [{ label: "Mentor payments", value: check.mentor_payments }] : []),
        ]
      }
      notes={
        check && [
          check.students_kept > 0 &&
            `${plural(check.students_kept, "student")} also take another course: they stay, with that course.`,
          check.moved_through_kept > 0 &&
            `${plural(check.moved_through_kept, "student")} with fees on another batch stay: only their seat here is freed.`,
        ]
      }
      confirmName={batch?.name}
      confirmLabel="Delete batch"
      pending={del.isPending}
      ready={!!check}
      onConfirm={() => batch && del.mutate(batch.id, { onSuccess: onClose })}
    />
  );
}
