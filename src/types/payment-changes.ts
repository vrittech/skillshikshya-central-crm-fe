/** Payment correction requests: a payment is never edited, someone else approves a change. */

export type PaymentChangeStatus = "pending" | "approved" | "rejected" | "outdated";

/** The fields a correction may change. Only changed fields are in `changes`. */
export interface PaymentChangeFields {
  amount?: string;
  payment_date?: string;
  account?: number | null;
  transaction_reference?: string | null;
  notes?: string | null;
}

/** The payment's values when the correction was asked; used to spot Outdated requests. */
export interface PaymentChangeSnapshot {
  amount?: string;
  payment_date?: string;
  account?: number | null;
  transaction_reference?: string | null;
  notes?: string | null;
  status?: string;
}

export interface PaymentChangeRequest {
  id: number;
  enrollment: number;
  /** Null once the payment was deleted for good. */
  payment: number | null;
  lead: number;
  lead_name: string;
  student_name: string | null;
  course_name: string;
  payment_status: string;
  changes: PaymentChangeFields;
  snapshot: PaymentChangeSnapshot;
  reason: string;
  status: PaymentChangeStatus;
  status_display: string;
  requested_by: number | null;
  requested_by_name: string | null;
  decided_by: number | null;
  decided_by_name: string | null;
  decided_at: string | null;
  reject_reason: string;
  created_at: string;
}

/** A decided correction attached to a payment row (latest approved or own rejected). */
export interface PaymentChangeSummary {
  id: number;
  changes: PaymentChangeFields;
  snapshot: PaymentChangeSnapshot;
  reason: string;
  status: PaymentChangeStatus;
  requested_by: number | null;
  requested_by_name: string | null;
  decided_by: number | null;
  decided_by_name: string | null;
  decided_at: string | null;
  reject_reason: string;
  created_at: string | null;
}
