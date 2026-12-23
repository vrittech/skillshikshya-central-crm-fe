import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  ApiDuePart,
  ApiEnrollment,
  ApiEnrollmentPayload,
  ApiFirstPayment,
  ApiStudent,
  ApiStudentDeleteCheck,
  ApiStudentDocument,
  ApiStudentPayload,
} from "@/types/leads-api";

export interface StudentListParams {
  page?: number;
  page_size?: number;
  search?: string;
  status?: string;
  status__in?: string;
  source?: number;
  assigned_counselor?: number;
  gender?: string;
  created_at__gte?: string;
  created_at__lte?: string;
  enrolled_at__gte?: string;
  enrolled_at__lte?: string;
  ordering?: string;
}

export const studentsService = {
  async list(params: StudentListParams = {}) {
    const { data } = await api.get<Paginated<ApiStudent>>("/students/", { params });
    return data;
  },
  /** Detail response — adds `total_paid`, `enrollment_count`, and `recent_payments`. */
  async get(id: number) {
    const { data } = await api.get<ApiStudent>(`/students/${id}/`);
    return data;
  },
  async create(payload: ApiStudentPayload) {
    const { data } = await api.post<ApiStudent>("/students/", payload);
    return data;
  },
  async update(id: number, payload: ApiStudentPayload) {
    const { data } = await api.patch<ApiStudent>(`/students/${id}/`, payload);
    return data;
  },
  /** Permanent: the student with every enrollment, payment, invoice, certificate and document. The lead stays. */
  async remove(id: number) {
    await api.delete(`/students/${id}/`);
  },
  /** What deleting the student would remove, for the warning before it. */
  async deleteCheck(id: number) {
    const { data } = await api.get<ApiStudentDeleteCheck>(`/students/${id}/delete-check/`);
    return data;
  },
  /**
   * Put the student in a course and batch: the lead's Enroll on the student's
   * lead (one is made for a student added by hand). pending only saves it.
   */
  async enroll(
    id: number,
    payload: ApiEnrollmentPayload,
    { firstPayment, dueDates, pending }: { firstPayment?: ApiFirstPayment; dueDates?: ApiDuePart[]; pending?: boolean } = {},
  ) {
    const { data } = await api.post<ApiEnrollment>(`/students/${id}/enroll/`, {
      ...payload,
      ...(firstPayment ? { first_payment: firstPayment } : {}),
      ...(dueDates?.length ? { due_dates: dueDates } : {}),
      ...(pending ? { pending: true } : {}),
    });
    return data;
  },

  /** Downloads the filtered student list as students.csv (same query params as list). */
  async exportCsv(params: Omit<StudentListParams, "page" | "page_size"> = {}) {
    const { data } = await api.get<Blob>("/students/export_csv/", {
      params,
      responseType: "blob",
    });
    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url;
    a.download = "students.csv";
    a.click();
    URL.revokeObjectURL(url);
  },



  // ---- documents ----
  async documents(studentId: number) {
    const { data } = await api.get<Paginated<ApiStudentDocument>>(
      `/students/${studentId}/documents/`,
    );
    return data;
  },
  async addDocument(studentId: number, payload: { document_type: string; file: string }) {
    const { data } = await api.post<ApiStudentDocument>(
      `/students/${studentId}/documents/`,
      payload,
    );
    return data;
  },
  async deleteDocument(studentId: number, id: number) {
    await api.delete(`/students/${studentId}/documents/${id}/`);
  },
};
