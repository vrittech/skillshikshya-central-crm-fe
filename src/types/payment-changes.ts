/** Payment corrections: one person asks, another approves (backend apps.lead.payment_changes). */

export type PaymentChangeStatus = "pending" | "approved" | "rejected" | "cancelled" | "outdated";

/** One field that changes, as staff read it: "Amount", "NPR 5,000", "NPR 15,000". */
export interface PaymentChangeDiff {
  label: string;
  before: string;
  after: string;
}

/** A correction as a payment row carries it. */
export interface PaymentChangeNote {
  id: number;
  diff: PaymentChangeDiff[];
  reason: string;
  reject_reason: string;
  requested_by: number | null;
  requested_by_name: string | null;
  decided_by_name: string | null;
  decided_at: string | null;
  created_at: string;
}

/** What every payment says about its corrections. */
export interface PaymentChangeState {
  /** Waiting for approval. */
  pending_change: PaymentChangeNote | null;
  /** The latest one applied. */
  last_correction: PaymentChangeNote | null;
  /** My own request, when it is the payment's latest and was rejected. */
  my_rejected_change: PaymentChangeNote | null;
}

/** One row of the inbox: GET /api/payment-changes/. */
export interface PaymentChangeRequest extends PaymentChangeNote {
  /** null once the payment was deleted. */
  payment: number | null;
  enrollment: number;
  lead: number;
  lead_name: string;
  course_name: string;
  status: PaymentChangeStatus;
  status_display: string;
}

/** POST …/payments/{id}/request-change/: only the fields to correct, and why. */
export interface RequestChangeBody {
  amount?: string;
  payment_date?: string;
  account?: number;
  transaction_reference?: string;
  notes?: string;
  reason: string;
}

export interface PaymentChangeListParams {
  status: PaymentChangeStatus;
  page?: number;
  page_size?: number;
}

export type PaymentChangeDecision =
  | { id: number; action: "approve" | "cancel" }
  | { id: number; action: "reject"; reason: string };
