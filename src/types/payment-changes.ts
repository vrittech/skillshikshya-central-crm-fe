/**
 * Wire types for payment correction requests.
 *
 * A payment is never edited directly. Someone with `lead.change_payment`
 * asks for a correction; someone else with `lead.approve_paymentchangerequest`
 * approves or rejects it. These types mirror `apps/lead/payment_edits.py`.
 */
import type { ApiPaymentStatus } from "./leads-api";

export type ApiPaymentCorrectionStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "outdated"
  | "cancelled";

/** The payment fields a correction can change. */
export interface ApiPaymentCorrectionFields {
  amount?: string;
  payment_date?: string;
  account?: number;
  account_name?: string;
  transaction_reference?: string | null;
  notes?: string | null;
}

/** The correction waiting on a payment row, if any. */
export interface ApiPaymentPendingCorrection {
  id: number;
  after: ApiPaymentCorrectionFields;
  /** Ready-made lines, e.g. "Amount: NPR 5,000 → NPR 7,000". */
  summary: string[];
  reason: string;
  requested_by: number | null;
  requested_by_name: string | null;
  created_at: string;
}

/** The latest approved correction, shown by the payment row's Corrected marker. */
export interface ApiPaymentLatestCorrection {
  id: number;
  summary: string[];
  reason: string;
  created_at: string;
  decided_at: string | null;
  requested_by_name: string | null;
  decided_by_name: string | null;
}

/** The signed-in requester's latest rejected correction on a payment row. */
export interface ApiMyRejectedCorrection {
  id: number;
  summary: string[];
  reason: string;
  reject_reason: string;
  decided_at: string | null;
  decided_by_name: string | null;
}

/** One correction request — GET /api/payment-corrections/. */
export interface ApiPaymentCorrection {
  id: number;
  /** Null once the payment was deleted; the request stays in the record. */
  payment: number | null;
  enrollment: number;
  lead: number;
  lead_name: string;
  course_name: string | null;
  payment_amount: string;
  payment_status: ApiPaymentStatus;
  before: ApiPaymentCorrectionFields;
  after: ApiPaymentCorrectionFields;
  summary: string[];
  reason: string;
  status: ApiPaymentCorrectionStatus;
  status_display: string;
  requested_by: number | null;
  requested_by_name: string | null;
  decided_by: number | null;
  decided_by_name: string | null;
  decided_at: string | null;
  reject_reason: string;
  created_at: string;
  can_decide: boolean;
  can_withdraw: boolean;
}

/** POST …/payments/{id}/correction-requests/: only changed fields plus the reason. */
export type ApiPaymentCorrectionRequest = Omit<ApiPaymentCorrectionFields, "account_name"> & {
  reason: string;
};

export interface PaymentCorrectionListParams {
  status?: ApiPaymentCorrectionStatus;
  lead?: number;
  enrollment?: number;
  payment?: number;
  page?: number;
  page_size?: number;
}
