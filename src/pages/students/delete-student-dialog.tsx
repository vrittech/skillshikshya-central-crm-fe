import { HardDeleteDialog } from "@/components/hard-delete-dialog";
import { useDeleteStudent, useStudentDeleteCheck } from "@/hooks/use-students";
import { apiErrorMessage } from "@/lib/api";
import type { ApiStudent } from "@/types/leads-api";

/**
 * Delete a student for good, with every enrollment, payment, invoice,
 * certificate and document. Shows the counts first and asks for the name.
 */
export function DeleteStudentDialog({
  student,
  onClose,
  onDeleted,
}: {
  student: ApiStudent | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const checkQ = useStudentDeleteCheck(student?.id ?? null);
  const check = checkQ.data?.student === student?.id ? checkQ.data : undefined;
  const del = useDeleteStudent();

  return (
    <HardDeleteDialog
      open={student != null}
      onClose={onClose}
      title={`Delete ${student?.full_name ?? "student"}?`}
      subtitle={student?.student_id ?? undefined}
      warning={
        <>
          <span className="text-destructive font-medium">
            The student, and all their payments, certificates, enrollments and placements will be deleted.
          </span>{" "}
          So will their invoices, money entries, due dates, history and documents.
          {student?.lead != null && " The lead stays, and is no longer converted."}
        </>
      }
      countsLoading={checkQ.isLoading}
      countsError={checkQ.isError ? apiErrorMessage(checkQ.error, "Could not check what this student has.") : null}
      counts={
        check && [
          { label: "Enrollments", value: check.enrollments },
          { label: "Payments", value: check.payments },
          { label: "Certificates", value: check.certificates },
          { label: "Placements", value: check.placements },
          { label: "Invoices", value: check.invoices },
          { label: "Money entries", value: check.money_entries },
          { label: "Documents", value: check.documents },
        ]
      }
      confirmName={student?.full_name}
      confirmLabel="Delete student"
      pending={del.isPending}
      ready={!!check}
      onConfirm={() =>
        student &&
        del.mutate(student.id, {
          onSuccess: () => {
            onClose();
            onDeleted?.();
          },
        })
      }
    />
  );
}
