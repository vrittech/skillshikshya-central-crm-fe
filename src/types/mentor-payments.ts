/** Mentor payments of course batches, in every workspace (requirement 11). B2B training costs are apart. */

export type MentorPaymentStatus = "to_pay" | "paid" | "counted";

export const MENTOR_PAYMENT_STATUS_LABEL: Record<MentorPaymentStatus, string> = {
  to_pay: "To pay",
  paid: "Paid",
  counted: "Counted",
};

export interface MentorPayment {
  id: number;
  course_batch: number;
  course_batch_name: string;
  course: number;
  course_name: string;
  batch_start_date: string | null;
  mentor: number;
  mentor_name: string;
  /** Copied from the mentor when added: internal sessions are only counted. */
  internal: boolean;
  /** 1st, 2nd, 3rd… payment (up to 12), or null for a one-off. */
  part: number | null;
  part_display: string;
  /** Money strings with 2 decimals; sessions may have halves ("6.50"). */
  sessions: string | null;
  rate: string | null;
  amount: string;
  due_on: string | null;
  status: MentorPaymentStatus;
  status_display: string;
  paid_on: string | null;
  note: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

/**
 * POST / PATCH /mentor-payments/. Left out: rate = the mentor's (or the external
 * average for an internal mentor), amount = sessions × rate, due_on = batch
 * start + 20 days × part, status = to_pay (external) or counted (internal).
 */
export interface MentorPaymentBody {
  course_batch?: number;
  mentor?: number;
  part?: number | null;
  sessions?: string | null;
  rate?: string | null;
  amount?: string | null;
  due_on?: string | null;
  status?: MentorPaymentStatus;
  paid_on?: string | null;
  note?: string;
}

export interface MentorPaymentParams {
  page?: number;
  page_size?: number;
  /** YYYY-MM, on paid on, else due on, else the day it was added. */
  month?: string;
  date__gte?: string;
  date__lte?: string;
  course_batch?: number;
  course?: number;
  mentor?: number;
  status?: MentorPaymentStatus;
  internal?: boolean;
  part?: number;
  search?: string;
  ordering?: string;
}

export interface MentorPaymentTotals {
  payments: number;
  sessions: string;
  amount: string;
  paid: string;
  to_pay: string;
  counted: string;
}

export interface MentorPaymentByMentor extends Omit<MentorPaymentTotals, "payments"> {
  mentor: number;
  mentor_name: string;
  internal: boolean;
  rate_per_session: string | null;
  batches: number;
  payments: number;
}

/** GET /mentor-payments/summary/: the month view's tiles and per-mentor totals. */
export interface MentorPaymentSummary {
  /** Average rate per session of the workspace's active external mentors; null when none has one. */
  average_rate: string | null;
  totals: MentorPaymentTotals;
  /** External first (biggest amount first), then internal. */
  by_mentor: MentorPaymentByMentor[];
}

export interface MentorMarkPaidResult {
  marked: number;
  paid_on: string;
  skipped: { id: number; reason: string }[];
}

/** On GET /course-batches/{id}/money/. */
export interface BatchMentorTotals {
  paid: string;
  to_pay: string;
  counted: string;
  total: string;
}
