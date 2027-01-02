import { api } from "@/lib/api";
import { fileNameFrom, saveBlob } from "@/lib/download";
import type { Paginated } from "@/types";
import type {
  ApiAdjustment,
  ApiAdjustmentKind,
  ApiLeadParked,
  ApiCourseInterest,
  ApiEnquiredAgain,
  ApiPhoneMatch,
  ApiEnrollment,
  ApiEnrollmentHistory,
  ApiEnrollmentPayload,
  ApiEnrollmentStatus,
  EnrollmentListParams,
  PaymentListParams,
  ApiFollowup,
  ApiLead,
  ApiLeadActivity,
  ApiLeadCall,
  ApiLeadDocument,
  ApiLeadPayload,
  ApiPayment,
  ApiPaymentChangePayload,
  ApiPaymentPayload,
  ApiSeatAction,
  ApiSeatActionBody,
  ApiDuePart,
  ApiFirstPayment,
  ApiReminderLog,
  ApiLeadFileType,
  ApiLeadImportOptions,
  ApiLeadImportPreview,
  ApiLeadImportResult,
  ApiLeadOrigin,
  ApiCompleteFollowupBody,
  ApiCompleteFollowupResult,
  ApiLeadSheetRow,
  ApiLedgerLead,
  ApiLedgerOptions,
  LedgerParams,
  ApiTransferBody,
  ApiTransferPreview,
  ApiTransferResult,
  ApiChangeCourseBody,
  ApiChangeCourseParams,
  ApiChangeCoursePreview,
  ApiCourseCheck,
  ApiLedgerRepeatBody,
  ApiRepeatBody,
} from "@/types/leads-api";
import type { JoinType } from "@/types";
import type { PaymentChangeRequest } from "@/types/payment-changes";
import type { ApiInvoice } from "@/types/invoices";

/** Query params accepted by GET /api/leads/ (see be-mds/lead_app_lead_api_guide.md). */
/**
 * GET /api/leads/ params. The list filters (source, status, priority,
 * primary_course, assigned_counselor, origin, join_type, enrollment_status, …)
 * take one value or a comma list ("12,34,blank"); `blank` = nothing in that field.
 */
export interface LeadListParams {
  page?: number;
  page_size?: number;
  search?: string;
  source?: number | string;
  source__in?: string;
  campaign?: number;
  campaign__in?: string;
  province?: number;
  province__in?: string;
  city?: number;
  city__in?: string;
  priority?: number | string;
  status?: number | string;
  status__in?: string;
  assigned_counselor?: number | string;
  primary_course?: number | string;
  /** B2B: the organization's sector. */
  sector?: number;
  sector__isnull?: boolean;
  /** true: leads with no status (B2B: the No stage tab). */
  status__isnull?: boolean;
  /** true: only valid Nepal mobile numbers; false: only the others. */
  /** false: the New tab (nobody has answered yet); true: the Responded tab. Neither has dead leads. */
  responded?: boolean;
  /** true: the Dead leads tab. */
  dead?: boolean;
  /** The Not interested or Interested in next batch tab. */
  parked?: ApiLeadParked;
  /** An action's tab (Settings › Actions). */
  action?: number;
  is_converted?: boolean;
  /** true: students too. Lists of leads leave out a lead that became a student. */
  with_students?: boolean;
  is_archived?: boolean;
  include_archived?: boolean;
  tags?: number;
  lead_score__gte?: number;
  lead_score__lte?: number;
  expected_revenue__gte?: number;
  expected_revenue__lte?: number;
  next_followup_at__gte?: string;
  next_followup_at__lte?: string;
  last_contact_at__gte?: string;
  last_contact_at__lte?: string;
  created_at__gte?: string;
  created_at__lte?: string;
  /** Exact created day, `YYYY-MM-DD`. */
  created_date?: string;
  /** Created on or after, `YYYY-MM-DD` — date-only alternative to created_at__gte. */
  from_date?: string;
  /** Created on or before, `YYYY-MM-DD`. */
  to_date?: string;
  /** Leads with an enrollment in this status, e.g. "pending". */
  enrollment_status?: string;
  /** One origin or a comma list. */
  origin?: ApiLeadOrigin | string;
  /** Joins as: normal, jrp or otj (or a comma list). */
  join_type?: JoinType | string;
  /** OTJ leads of one partner, or of one OTJ batch. */
  otj_partner?: number;
  otj_batch?: number;
  /** Leads waiting for this course batch (Interested in next batch). */
  interested_batch?: number;
  /** Their batch starts on or after / before, `YYYY-MM-DD`. */
  interested_start_from?: string;
  interested_start_to?: string;
  ordering?: string;
}

/** The most rows the server sends in one page (CustomPagination.max_page_size). */
const MAX_PAGE = 100;

/** Counts for the cards on the lead list (GET /api/leads/summary/). */
export interface LeadSummary {
  pending_enrollment: number;
  new_this_week: number;
  new_last_week: number;
  followups_today: number;
  followups_overdue: number;
  enrolled_this_month: number;
  enrolled_last_month: number;
  /** Per origin: arrived today, in 7 days and this month, and still on New. */
  by_origin?: Record<ApiLeadOrigin, OriginCounts>;
}

export interface OriginCounts {
  today: number;
  week: number;
  month: number;
  new: number;
}

/** Query params accepted by GET /api/leads/{id}/calls/ (see lead_app_calls_api_guide.md). */
export interface CallListParams {
  page?: number;
  page_size?: number;
  direction?: "inbound" | "outbound";
  call_timestamp__gte?: string;
  call_timestamp__lte?: string;
  /** e.g. "-call_timestamp" for newest first. */
  ordering?: string;
}

export const leadsService = {
  async list(params: LeadListParams = {}) {
    const { data } = await api.get<Paginated<ApiLead>>("/leads/", { params });
    return data;
  },
  async summary() {
    const { data } = await api.get<LeadSummary>("/leads/summary/");
    return data;
  },
  /** Leads on Ledger (from the old sheet, not answered yet), newest sheet date first. */
  async ledger(params: LedgerParams = {}) {
    const { data } = await api.get<Paginated<ApiLedgerLead>>("/leads/ledger/", { params });
    return data;
  },
  async ledgerOptions() {
    const { data } = await api.get<ApiLedgerOptions>("/leads/ledger-options/");
    return data;
  },
  /** The lead's rows from the old sheet, newest first. */
  async sheetRows(id: number) {
    const { data } = await api.get<ApiLeadSheetRow[]>(`/leads/${id}/sheet-rows/`);
    return data;
  },
  async get(id: number) {
    const { data } = await api.get<ApiLead>(`/leads/${id}/`);
    return data;
  },
  async create(payload: ApiLeadPayload) {
    const { data } = await api.post<ApiLead>("/leads/", payload);
    return data;
  },
  /** Leads with this phone number. */
  async phoneMatch(phone: string, exclude?: number) {
    const { data } = await api.get<ApiPhoneMatch[]>("/leads/phone-match/", {
      params: { phone, exclude },
    });
    return data;
  },
  /** The New lead form found this lead by phone: put the form on it. All or nothing. */
  async enquiredAgain(id: number, body: ApiEnquiredAgain) {
    const { data } = await api.post<ApiLead>(`/leads/${id}/enquired-again/`, body);
    return data;
  },
  async update(id: number, payload: ApiLeadPayload) {
    const { data } = await api.patch<ApiLead>(`/leads/${id}/`, payload);
    return data;
  },
  async remove(id: number) {
    // Soft delete (is_deleted=true) — recoverable from the recycle bin.
    await api.delete(`/leads/${id}/`);
  },
  async archive(id: number) {
    await api.post(`/leads/${id}/archive/`, {});
  },
  async restore(id: number) {
    await api.post(`/leads/${id}/restore/`, {});
  },
  /** Move leads to another workspace; dry_run says what would happen. */
  async transfer(body: ApiTransferBody) {
    const { data } = await api.post(`/leads/transfer/`, body);
    return data as ApiTransferPreview | ApiTransferResult;
  },

  async markDead(id: number, reason: string) {
    const { data } = await api.post<ApiLead>(`/leads/${id}/mark-dead/`, { reason });
    return data;
  },
  async bringBack(id: number) {
    const { data } = await api.post<ApiLead>(`/leads/${id}/bring-back/`, {});
    return data;
  },
  /** Make the signed-in user the lead's counselor (needed to log its calls). */
  async assignMe(id: number) {
    const { data } = await api.post<ApiLead>(`/leads/${id}/assign-me/`, {});
    return data;
  },
  async purge(id: number) {
    await api.post(`/leads/${id}/purge/`, {});
  },
  async recycleBin(params: LeadListParams = {}) {
    const { data } = await api.get<Paginated<ApiLead>>("/leads/recycle_bin/", { params });
    return data;
  },

  // ---- nested collections ----
  // The lead page shows each list whole, up to the server's 100 a page.
  async courseInterests(leadId: number) {
    const { data } = await api.get<Paginated<ApiCourseInterest>>(`/leads/${leadId}/course-interests/`, {
      params: { page_size: MAX_PAGE },
    });
    return data;
  },
  async addCourseInterest(leadId: number, payload: Partial<ApiCourseInterest>) {
    const { data } = await api.post<ApiCourseInterest>(`/leads/${leadId}/course-interests/`, payload);
    return data;
  },
  async removeCourseInterest(leadId: number, id: number) {
    await api.delete(`/leads/${leadId}/course-interests/${id}/`);
  },
  async enrollments(leadId: number, params: EnrollmentListParams = {}) {
    const { data } = await api.get<Paginated<ApiEnrollment>>(`/leads/${leadId}/enrollments/`, {
      params: { page_size: MAX_PAGE, ...params },
    });
    return data;
  },
  async enrollment(leadId: number, id: number) {
    const { data } = await api.get<ApiEnrollment>(`/leads/${leadId}/enrollments/${id}/`);
    return data;
  },
  async addEnrollment(leadId: number, payload: ApiEnrollmentPayload) {
    const { data } = await api.post<ApiEnrollment>(`/leads/${leadId}/enrollments/`, payload);
    return data;
  },
  /**
   * Add an enrollment and confirm it with the first payment in one step: the
   * lead becomes a student. A refusal keeps nothing.
   */
  async enroll(
    leadId: number,
    payload: ApiEnrollmentPayload,
    firstPayment?: ApiFirstPayment,
    dueDates?: ApiDuePart[],
  ) {
    const { data } = await api.post<ApiEnrollment>(`/leads/${leadId}/enrollments/enroll/`, {
      ...payload,
      ...(firstPayment ? { first_payment: firstPayment } : {}),
      ...(dueDates?.length ? { due_dates: dueDates } : {}),
    });
    return data;
  },
  async updateEnrollment(leadId: number, id: number, payload: ApiEnrollmentPayload) {
    const { data } = await api.patch<ApiEnrollment>(`/leads/${leadId}/enrollments/${id}/`, payload);
    return data;
  },
  /** Cancel with a reason — the only way to cancel; PATCH refuses it. */
  /**
   * Confirm a pending enrollment. This makes the lead a student and sends the
   * fee invoice. Something must be paid first: firstPayment records it in the
   * same step.
   */
  async confirmEnrollment(
    leadId: number,
    id: number,
    dueDates?: ApiDuePart[],
    firstPayment?: ApiFirstPayment,
    soldBy?: number,
  ) {
    const { data } = await api.post<ApiEnrollment>(`/leads/${leadId}/enrollments/${id}/confirm/`, {
      ...(dueDates?.length ? { due_dates: dueDates } : {}),
      ...(firstPayment ? { first_payment: firstPayment } : {}),
      ...(soldBy != null ? { sold_by: soldBy } : {}),
    });
    return data;
  },

  /** Credit a confirmed sale to another agent, with a reason. */
  async changeAgent(leadId: number, id: number, soldBy: number, reason: string) {
    const { data } = await api.post<ApiEnrollment>(`/leads/${leadId}/enrollments/${id}/agent/`, {
      sold_by: soldBy,
      reason,
    });
    return data;
  },

  /** Change the due dates, with a reason. The parts must add up to the agreed amount. */
  async setDueDates(leadId: number, id: number, dueDates: ApiDuePart[], reason: string) {
    const { data } = await api.post<ApiEnrollment>(
      `/leads/${leadId}/enrollments/${id}/due-dates/`,
      { due_dates: dueDates, reason },
    );
    return data;
  },

  /** Make a new fee invoice when the old one was cancelled. */
  async makeFeeInvoice(leadId: number, id: number) {
    const { data } = await api.post<ApiInvoice>(`/leads/${leadId}/enrollments/${id}/fee-invoice/`, {});
    return data;
  },

  /** Email the student a payment reminder now. */
  async sendReminder(leadId: number, id: number): Promise<{ detail: string; to: string }> {
    const { data } = await api.post<{ detail: string; to: string }>(
      `/leads/${leadId}/enrollments/${id}/send-reminder/`,
      {},
    );
    return data;
  },

  /** Join batch, Move, Pause or Resume — each adds a seat history row. */
  async seatAction(leadId: number, id: number, action: ApiSeatAction, body: ApiSeatActionBody) {
    const path = action === "join" ? "join-batch" : action;
    const { data } = await api.post<ApiEnrollment>(
      `/leads/${leadId}/enrollments/${id}/${path}/`,
      body,
    );
    return data;
  },

  /** Before a new enrollment: does the person already take this course? */
  async courseCheck(leadId: number, course: number) {
    const { data } = await api.get<ApiCourseCheck>(`/leads/${leadId}/enrollments/course-check/`, {
      params: { course },
    });
    return data;
  },

  /** A repeat seat in another batch of the same course: no new fee; the money stays on this one. */
  /** Someone the old sheet shows as Enrolled sits a batch again: free, confirmed, marked as a repeat. */
  async ledgerRepeat(leadId: number, body: ApiLedgerRepeatBody) {
    const { data } = await api.post<ApiEnrollment>(`/leads/${leadId}/ledger-repeat/`, body);
    return data;
  },

  async addRepeat(leadId: number, id: number, body: ApiRepeatBody) {
    const { data } = await api.post<ApiEnrollment>(`/leads/${leadId}/enrollments/${id}/repeat/`, body);
    return data;
  },

  /** What Change course would do with the money, without doing it. */
  async changeCoursePreview(leadId: number, id: number, params: ApiChangeCourseParams) {
    const { data } = await api.get<ApiChangeCoursePreview>(
      `/leads/${leadId}/enrollments/${id}/change-course-preview/`,
      { params },
    );
    return data;
  },

  /** Move to another course: what was paid stays on this one and counts toward the new one. */
  async changeCourse(leadId: number, id: number, body: ApiChangeCourseBody) {
    const { data } = await api.post<ApiEnrollment>(
      `/leads/${leadId}/enrollments/${id}/change-course/`,
      body,
    );
    return data;
  },

  /** Cancel with a reason. With voidPayments its payments, receipts and fee invoice are voided too. */
  async cancelEnrollment(leadId: number, id: number, reason: string, voidPayments = false) {
    const { data } = await api.post<ApiEnrollment>(
      `/leads/${leadId}/enrollments/${id}/cancel/`,
      { reason, void_payments: voidPayments },
    );
    return data;
  },
  /** Undo a cancel with a reason — back to the status it had before. */
  async reinstateEnrollment(leadId: number, id: number, reason: string) {
    const { data } = await api.post<ApiEnrollment>(
      `/leads/${leadId}/enrollments/${id}/reinstate/`,
      { reason },
    );
    return data;
  },
  /** Set the status of a confirmed enrollment, with a reason. */
  async changeEnrollmentStatus(
    leadId: number,
    id: number,
    status: ApiEnrollmentStatus,
    reason: string,
  ) {
    const { data } = await api.post<ApiEnrollment>(
      `/leads/${leadId}/enrollments/${id}/status/`,
      { status, reason },
    );
    return data;
  },
  /** Add an extra charge, discount, write-off or refund (needs a reason). */
  async addAdjustment(
    leadId: number,
    enrollmentId: number,
    payload: { kind: ApiAdjustmentKind; amount: string; reason: string },
  ) {
    const { data } = await api.post<ApiAdjustment>(
      `/leads/${leadId}/enrollments/${enrollmentId}/adjustments/`,
      payload,
    );
    return data;
  },
  /** Payment reminders sent for one enrollment, newest first. */
  async enrollmentReminders(leadId: number, enrollmentId: number) {
    const { data } = await api.get<Paginated<ApiReminderLog>>(
      `/leads/${leadId}/enrollments/${enrollmentId}/reminders/`,
      { params: { page_size: 100 } },
    );
    return data;
  },
  /** Reason trail of one enrollment, newest first (read-only). */
  async enrollmentHistory(leadId: number, enrollmentId: number) {
    const { data } = await api.get<Paginated<ApiEnrollmentHistory>>(
      `/leads/${leadId}/enrollments/${enrollmentId}/history/`,
      { params: { page_size: 100 } },
    );
    return data;
  },
  async payments(leadId: number, enrollmentId: number, params: PaymentListParams = {}) {
    const { data } = await api.get<Paginated<ApiPayment>>(
      `/leads/${leadId}/enrollments/${enrollmentId}/payments/`,
      { params },
    );
    return data;
  },
  async addPayment(leadId: number, enrollmentId: number, payload: ApiPaymentPayload) {
    const { data } = await api.post<ApiPayment>(
      `/leads/${leadId}/enrollments/${enrollmentId}/payments/`,
      payload,
    );
    return data;
  },
  /** Pending -> successful (money received). Issues the receipt. */
  async confirmPayment(leadId: number, enrollmentId: number, id: number) {
    const { data } = await api.post<ApiPayment>(
      `/leads/${leadId}/enrollments/${enrollmentId}/payments/${id}/confirm/`,
      {},
    );
    return data;
  },
  /** Ask for a payment to be corrected. Someone else with the approve right decides. */
  async requestPaymentChange(
    leadId: number,
    enrollmentId: number,
    id: number,
    payload: ApiPaymentChangePayload,
  ) {
    const { data } = await api.post<PaymentChangeRequest>(
      `/leads/${leadId}/enrollments/${enrollmentId}/payments/${id}/request-change/`,
      payload,
    );
    return data;
  },
  /** Payments are never edited: a wrong one is voided with a reason. */
  /** Move a payment to another account; the reason goes in the enrollment's history. */
  async changePaymentAccount(leadId: number, enrollmentId: number, id: number, account: number, reason: string) {
    const { data } = await api.post<ApiPayment>(
      `/leads/${leadId}/enrollments/${enrollmentId}/payments/${id}/account/`,
      { account, reason },
    );
    return data;
  },
  /** Permanent delete with its receipt and online payment; adds a "Payment deleted" history row. */
  async deletePayment(leadId: number, enrollmentId: number, id: number, reason: string) {
    await api.delete(`/leads/${leadId}/enrollments/${enrollmentId}/payments/${id}/`, { data: { reason } });
  },
  async voidPayment(leadId: number, enrollmentId: number, id: number, reason: string) {
    const { data } = await api.post<ApiPayment>(
      `/leads/${leadId}/enrollments/${enrollmentId}/payments/${id}/void/`,
      { reason },
    );
    return data;
  },
  /** A new receipt for a successful payment whose receipt was cancelled. */
  async makeReceipt(leadId: number, enrollmentId: number, id: number) {
    const { data } = await api.post<ApiInvoice>(
      `/leads/${leadId}/enrollments/${enrollmentId}/payments/${id}/receipt/`,
      {},
    );
    return data;
  },
  async calls(leadId: number, params: CallListParams = {}) {
    const { data } = await api.get<Paginated<ApiLeadCall>>(`/leads/${leadId}/calls/`, {
      params: { page_size: MAX_PAGE, ...params },
    });
    return data;
  },
  async addCall(leadId: number, payload: Partial<ApiLeadCall>) {
    const { data } = await api.post<ApiLeadCall>(`/leads/${leadId}/calls/`, payload);
    return data;
  },
  /** A call nobody picked up, with a follow-up for tomorrow. The lead's status stays. */
  async callNotReceived(leadId: number, body: { call_timestamp?: string; phone_number?: string } = {}) {
    const { data } = await api.post<ApiLeadCall>(`/leads/${leadId}/calls/not-received/`, body);
    return data;
  },
  /** PATCH a call — backend silently ignores duration_seconds/caller changes. */
  async updateCall(leadId: number, callId: number, payload: Partial<ApiLeadCall>) {
    const { data } = await api.patch<ApiLeadCall>(`/leads/${leadId}/calls/${callId}/`, payload);
    return data;
  },
  /** Save (or replace) a logged call's recording. */
  async uploadCallRecording(leadId: number, callId: number, file: File, durationSeconds?: number) {
    const form = new FormData();
    form.append("file", file);
    if (durationSeconds) form.append("duration_seconds", String(Math.round(durationSeconds)));
    const { data } = await api.post<ApiLeadCall>(`/leads/${leadId}/calls/${callId}/recording/`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },
  async removeCallRecording(leadId: number, callId: number) {
    await api.delete(`/leads/${leadId}/calls/${callId}/recording/`);
  },
  /** The recording itself, for an <audio> element. */
  async callRecordingAudio(leadId: number, callId: number) {
    const { data } = await api.get<Blob>(`/leads/${leadId}/calls/${callId}/recording/`, {
      responseType: "blob",
    });
    return data;
  },
  async activities(leadId: number) {
    const { data } = await api.get<Paginated<ApiLeadActivity>>(`/leads/${leadId}/activities/`, {
      params: { page_size: MAX_PAGE },
    });
    return data;
  },
  async addActivity(leadId: number, payload: Partial<ApiLeadActivity>) {
    const { data } = await api.post<ApiLeadActivity>(`/leads/${leadId}/activities/`, payload);
    return data;
  },
  async followups(leadId: number) {
    const { data } = await api.get<Paginated<ApiFollowup>>(`/leads/${leadId}/followups/`, {
      params: { page_size: MAX_PAGE },
    });
    return data;
  },
  async addFollowup(leadId: number, payload: Partial<ApiFollowup>) {
    const { data } = await api.post<ApiFollowup>(`/leads/${leadId}/followups/`, payload);
    return data;
  },
  /** Complete a follow-up and say what comes next, in one step. */
  async completeFollowup(leadId: number, id: number, body: ApiCompleteFollowupBody) {
    const { data } = await api.post<ApiCompleteFollowupResult>(`/leads/${leadId}/followups/${id}/complete/`, body);
    return data;
  },
  /** Cancel a pending or missed follow-up; the reason is required. */
  async cancelFollowup(leadId: number, id: number, reason: string) {
    const { data } = await api.post<ApiFollowup>(`/leads/${leadId}/followups/${id}/cancel/`, { reason });
    return data;
  },
  /** Make the follow-up the signed-in user's, so they can complete or move it. */
  async takeOverFollowup(leadId: number, id: number) {
    const { data } = await api.post<ApiFollowup>(`/leads/${leadId}/followups/${id}/take-over/`);
    return data;
  },
  async updateFollowup(leadId: number, id: number, payload: Partial<ApiFollowup>) {
    const { data } = await api.patch<ApiFollowup>(`/leads/${leadId}/followups/${id}/`, payload);
    return data;
  },
  async documents(leadId: number) {
    const { data } = await api.get<Paginated<ApiLeadDocument>>(`/leads/${leadId}/documents/`, {
      params: { page_size: MAX_PAGE },
    });
    return data;
  },
  async addDocument(leadId: number, payload: { document_type: string; file: string }) {
    const { data } = await api.post<ApiLeadDocument>(`/leads/${leadId}/documents/`, payload);
    return data;
  },

  /** Absolute URL for the CSV export (opened in a new tab; cookies authenticate). */
  /** Downloads the leads the list shows (its filters, not its page), or only `ids`. */
  async exportLeads(params: LeadListParams, fileType: ApiLeadFileType, ids?: number[]) {
    const query: Record<string, unknown> = { ...params, file_type: fileType };
    delete query.page;
    delete query.page_size;
    if (ids?.length) query.ids = ids.join(",");
    const res = await api.get<Blob>("/leads/export_csv/", { params: query, responseType: "blob" });
    saveBlob(res.data, fileNameFrom(res.headers["content-disposition"], `leads.${fileType}`));
  },
  /** The leads Ledger shows after its filters and search, as Excel. */
  async exportLedger(params: LedgerParams) {
    const query: Record<string, unknown> = { ...params };
    delete query.page;
    delete query.page_size;
    const res = await api.get<Blob>("/leads/ledger/export/", { params: query, responseType: "blob" });
    saveBlob(res.data, fileNameFrom(res.headers["content-disposition"], "ledger.xlsx"));
  },
  /** The import template: CSV, or Excel with dropdowns of the CRM's lists. */
  async importTemplate(fileType: ApiLeadFileType) {
    const res = await api.get<Blob>("/leads/import-template/", {
      params: { file_type: fileType },
      responseType: "blob",
    });
    saveBlob(res.data, fileNameFrom(res.headers["content-disposition"], `lead-import-template.${fileType}`));
  },
  /** Checks a file and says what an import would do. Saves nothing. */
  async importPreview(options: ApiLeadImportOptions) {
    const { data } = await api.post<ApiLeadImportPreview>("/leads/import/preview/", importForm(options), {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },
  /** Saves the rows that pass; duplicates only with duplicates: "import". */
  async importLeads(options: ApiLeadImportOptions) {
    const { data } = await api.post<ApiLeadImportResult>("/leads/import/", importForm(options), {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },
};

function importForm(options: ApiLeadImportOptions) {
  const form = new FormData();
  for (const [key, value] of Object.entries(options)) {
    if (value == null || value === "") continue;
    form.append(key, value instanceof File ? value : String(value));
  }
  return form;
}
