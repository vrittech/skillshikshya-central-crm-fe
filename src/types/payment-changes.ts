/** Payment corrections: one person asks, another approves (backend apps.lead.payment_edits). */

export type PaymentChangeStatus = "pending" | "approved" | "rejected" | "cancelled" | "outdated";

/** The fields of a payment that can be corrected. */
export interface PaymentChangeFields {
  amount?: string;
  payment_date?: string;
  account?: number;
  transaction_reference?: string;
  notes?: string;
}

/** POST …/payments/{id}/request-change/: only the fields to change, plus the reason. */
export type PaymentChangeBody = PaymentChangeFields & { reason: string };

/** One changed field in words, e.g. Amount, "NPR 5,000", "NPR 7,000". */
export interface ChangedField {
  field: keyof PaymentChangeFields;
  label: string;
  before: string;
  after: string;
}

/** A correction as a payment row shows it. */
export interface PaymentChangeNote {
  id: number;
  changes: ChangedField[];
  reason: string;
  requested_by: number | null;
  requested_by_name: string | null;
  decided_by_name: string | null;
  decided_at: string | null;
  reject_reason: string;
  created_at: string;
}

/** What every payment carries about its corrections. */
export interface PaymentCorrections {
  /** Waiting for approval. */
  pending_change: PaymentChangeNote | null;
  /** The latest approved one, and how many were approved. */
  last_correction: PaymentChangeNote | null;
  edit_count: number;
  /** My own latest request, when it was rejected. */
  my_rejected_change: PaymentChangeNote | null;
}

/** GET /api/payment-changes/ */
export interface ApiPaymentChange extends PaymentChangeNote {
  /** null once the payment is deleted. */
  payment: number | null;
  enrollment: number;
  lead: number;
  lead_name: string;
  course_name: string;
  status: PaymentChangeStatus;
  status_display: string;
  decided_by: number | null;
  can_decide: boolean;
  can_cancel: boolean;
}

export interface PaymentChangeListParams {
  status?: PaymentChangeStatus;
  mine?: boolean;
  page?: number;
  page_size?: number;
}
