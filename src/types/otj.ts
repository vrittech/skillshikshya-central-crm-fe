/**
 * OTJ: partner colleges and companies, their OTJ batches, the students in them
 * (members) and the partner's bulk payments. Money is a string with 2 decimals.
 */

export type OtjPartnerKind = "college" | "company" | "other";

/** Closed and completed take no new members; completed also puts its members on Ledger. */
export type OtjBatchStatus = "upcoming" | "running" | "closed" | "completed";

/** Students, fee, paid and due across one partner's batches, or one batch. */
export interface OtjTotals {
  members: number;
  fee: string;
  paid: string;
  due: string;
}

export interface OtjPartner {
  id: number;
  name: string;
  kind: OtjPartnerKind;
  address: string;
  phone: string;
  email: string;
  contact_person: string;
  contact_phone: string;
  notes: string;
  /** Switched off: no new OTJ batches. */
  is_active: boolean;
  batches_count: number;
  totals: OtjTotals;
  created_by: number | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export type OtjPartnerPayload = Partial<
  Pick<
    OtjPartner,
    "name" | "kind" | "address" | "phone" | "email" | "contact_person" | "contact_phone" | "notes" | "is_active"
  >
>;

export interface OtjPartnerListParams {
  page?: number;
  page_size?: number;
  search?: string;
  is_active?: boolean;
}

export interface OtjBatch {
  id: number;
  partner: number;
  partner_name: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  /** The default fee for each new member. */
  fee_per_student: string;
  /** Closed or completed: no new members; payments can still be recorded. */
  status: OtjBatchStatus;
  /** Set by the server when the status becomes completed; cleared when it changes back. */
  completed_at: string | null;
  notes: string;
  totals: OtjTotals;
  /** Members given a course, with or without a course batch. */
  assigned_count: number;
  /** Of those, the ones sitting in a course batch. */
  seated_count: number;
  created_at: string;
  updated_at: string;
}

export type OtjBatchPayload = Partial<
  Pick<OtjBatch, "partner" | "name" | "start_date" | "end_date" | "fee_per_student" | "status" | "notes">
>;

export interface OtjBatchListParams {
  page?: number;
  page_size?: number;
  partner?: number;
  status?: OtjBatchStatus;
  search?: string;
}

/** The member's course, or null when they have none. current_batch is null: no batch yet. */
export interface OtjMemberEnrollment {
  id: number;
  status: string;
  course: number;
  course_name: string;
  current_batch: number | null;
  current_batch_name: string | null;
}

/** A lead in an OTJ batch, with the fee the partner pays for them. */
export interface OtjMember {
  id: number;
  otj_batch: number;
  otj_batch_name: string;
  partner: number;
  partner_name: string;
  lead: number;
  name: string;
  phone: string | null;
  email: string | null;
  reference_number: string;
  is_student: boolean;
  fee: string;
  paid: string;
  due: string;
  enrollment: OtjMemberEnrollment | null;
  notes: string;
  created_at: string;
  /** Add one only: false when an existing lead (same phone) was used. */
  lead_was_made?: boolean;
}

export interface OtjMemberListParams {
  page?: number;
  page_size?: number;
  otj_batch?: number;
  partner?: number;
  lead?: number;
  /** Has a course (with or without a batch), or not. */
  assigned?: boolean;
  /** Sits in a course batch, or not. */
  seated?: boolean;
  search?: string;
}

/** Add one member: a new person, or an existing lead. */
export type OtjAddMemberBody =
  | { lead: number; fee?: string; notes?: string }
  | { full_name: string; phone: string; email?: string; course?: number | null; fee?: string; notes?: string };

export interface OtjAddManyRow {
  full_name: string;
  phone: string;
  email?: string;
}

export interface OtjAddManyBody {
  rows: OtjAddManyRow[];
  fee?: string;
  course?: number | null;
}

export interface OtjAddManyResult {
  added: number;
  new_leads: number;
  members: OtjMember[];
}

/** Give a course; the course batch is optional (no seat yet without it). */
export interface OtjAssignBody {
  course: number;
  course_batch?: number | null;
  shift?: number | null;
  reason?: string;
}

/** Ticked members of one OTJ batch. */
export interface OtjAssignManyBody extends OtjAssignBody {
  members: number[];
}

export interface OtjBulkSkipped {
  member: number;
  name: string;
}

export interface OtjAssignManyResult {
  assigned: number;
  skipped: OtjBulkSkipped[];
  members: OtjMember[];
}

export interface OtjUnassignManyResult {
  unassigned: number;
  skipped: OtjBulkSkipped[];
  members: OtjMember[];
}

export interface OtjPaymentLine {
  id: number;
  member: number;
  name: string;
  otj_batch: number;
  amount: string;
}

export interface OtjPayment {
  id: number;
  partner: number;
  partner_name: string;
  /** Set when every line is from one OTJ batch. */
  otj_batch: number | null;
  otj_batch_name: string | null;
  amount: string;
  payment_date: string;
  account: number | null;
  account_name: string | null;
  reference: string;
  note: string;
  received_by: number;
  received_by_name: string;
  created_at: string;
  voided_at: string | null;
  voided_by: number | null;
  voided_by_name: string | null;
  void_reason: string;
  lines: OtjPaymentLine[];
}

export interface OtjPaymentListParams {
  page?: number;
  page_size?: number;
  partner?: number;
  otj_batch?: number;
  member?: number;
  voided?: boolean;
  ordering?: string;
}

/** Record a partner payment: lines per member, or everything still due in one OTJ batch. */
export interface OtjRecordPaymentBody {
  partner: number;
  otj_batch?: number;
  pay_full_due?: boolean;
  payment_date?: string;
  account?: number | null;
  reference?: string;
  note?: string;
  lines?: { member: number; amount: string }[];
}
