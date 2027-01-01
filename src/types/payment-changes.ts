export type PaymentChangeStatus = "pending" | "approved" | "rejected" | "outdated";

export interface PaymentChangeFields {
  amount?: string;
  payment_date?: string | null;
  account_id?: number | null;
  transaction_reference?: string;
  notes?: string;
}

export interface PaymentChangeRequest {
  id: number;
  payment: number;
  enrollment_id: number;
  student_id: number;
  student_name: string | null;
  course_name: string | null;
  changes: PaymentChangeFields;
  snapshot: PaymentChangeFields;
  reason: string;
  status: PaymentChangeStatus;
  requested_by: number | null;
  requested_by_name: string | null;
  decided_by: number | null;
  decided_by_name: string | null;
  decided_at: string | null;
  reject_reason: string;
  created_at: string;
}

export interface RequestPaymentChangePayload {
  changes: PaymentChangeFields;
  reason: string;
}
