import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { studentsService, type StudentListParams } from "@/services/students.service";
import type {
  ApiStudentPayload,
} from "@/types/leads-api";

export function useStudents(params: StudentListParams) {
  return useQuery({
    queryKey: ["students", params],
    queryFn: () => studentsService.list(params),
    placeholderData: keepPreviousData,
  });
}

export function useStudent(id: number | null) {
  return useQuery({
    queryKey: ["student", id],
    queryFn: () => studentsService.get(id as number),
    enabled: id != null,
  });
}

export function useCreateStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ApiStudentPayload) => studentsService.create(payload),
    onSuccess: (s) => {
      toast.success(`Student ${s.student_id} created`);
      void qc.invalidateQueries({ queryKey: ["students"] });
      void qc.invalidateQueries({ queryKey: ["leads"] });
      // Creating a student from a lead converts it, claims its enrollments,
      // and generates a course-fee invoice per un-invoiced enrollment.
      void qc.invalidateQueries({ queryKey: ["lead"] });
      void qc.invalidateQueries({ queryKey: ["enrollments"] });
      void qc.invalidateQueries({ queryKey: ["invoices"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not create student")),
  });
}

/** What deleting a student would remove (enrollments, payments, certificates…). */
export function useStudentDeleteCheck(id: number | null) {
  return useQuery({
    queryKey: ["students", "delete-check", id],
    queryFn: () => studentsService.deleteCheck(id as number),
    enabled: id != null,
    staleTime: 0,
  });
}

/** Delete a student for good, with every enrollment, payment, invoice, certificate and document. The lead stays. */
export function useDeleteStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => studentsService.remove(id),
    onSuccess: () => {
      toast.success("Student deleted");
      for (const key of [
        "students", "student", "lead", "leads", "enrollments", "payments", "invoices", "certificates",
        "course-batches", "reports", "teams",
      ]) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the student")),
  });
}

export function useUpdateStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: ApiStudentPayload }) =>
      studentsService.update(id, payload),
    onSuccess: (s) => {
      toast.success("Student updated");
      void qc.invalidateQueries({ queryKey: ["students"] });
      void qc.invalidateQueries({ queryKey: ["student", s.id] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not update student")),
  });
}

/* --------------------------------------------------------------- documents */

export function useStudentDocuments(studentId: number | null) {
  return useQuery({
    queryKey: ["student", studentId, "documents"],
    queryFn: () => studentsService.documents(studentId as number),
    enabled: studentId != null,
  });
}
