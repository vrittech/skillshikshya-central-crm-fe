import type { ApiPayment, ApiPaymentStatus } from "@/types/leads-api";

/** The fields of a payment that a correction can change. */
export interface ApiPaymentEditFields {
  amount?: string;
  payment_date?: string;
  account?: number | null;
  account_name?: string;
  transaction_reference?: string | null;
  notes?: string | null;
}

/** The enrollment's money figures, to check a correction's new amount before Save. */
export interface CorrectionMoney {
  remaining_amount: string;
  pending_total?: string;
  total_paid?: string;
  refunds_total?: string;
}

export type ApiPaymentChangeStatus = "pending" | "approved" | "rejected" | "outdated" | "withdrawn";

/** A short view of one correction, shown on a payment row. */
export interface ApiPaymentCorrectionBrief {
  id: number;
  /** Ready-made lines, e.g. "Amount: NPR 5,000 → NPR 6,000". */
  summary: string[];
  snapshot: ApiPaymentEditFields;
  changes: ApiPaymentEditFields;
  reason: string;
  requested_by_name: string | null;
  decided_by_name: string | null;
  decided_at: string | null;
  reject_reason: string;
  created_at: string;
}

/** One payment correction request — GET /api/payment-changes/. */
export interface ApiPaymentChange {
  id: number;
  payment: number | null;
  enrollment: number;
  lead: number;
  lead_name: string;
  student_name: string;
  course: number;
  course_name: string | null;
  payment_amount: string | null;
  payment_status: ApiPaymentStatus | null;
  snapshot: ApiPaymentEditFields;
  changes: ApiPaymentEditFields;
  summary: string[];
  reason: string;
  status: ApiPaymentChangeStatus;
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

/** POST …/payments/{id}/request-change/: only the fields that change, plus the reason. */
export type ApiPaymentCorrectionBody = Omit<ApiPaymentEditFields, "account_name"> & { reason: string };

/** The reply to asking: 201 Created with the new request and the payment. */
export interface ApiPaymentCorrectionResult {
  change: ApiPaymentChange;
  payment: ApiPayment;
}

export interface PaymentChangeListParams {
  status?: ApiPaymentChangeStatus;
  lead?: number;
  enrollment?: number;
  payment?: number;
  mine?: boolean;
  page?: number;
  page_size?: number;
}
