/**
 * Backend wire types — mirror the live API exactly (snake_case, integer PKs)
 * as documented in `docs/be-mds/*`. These are what services send/receive;
 * `data/lead-adapters.ts` maps them to the rich UI model in `types/leads.ts`.
 *
 * Fields the BE does not yet provide (see `docs/lead-additional.md`) are typed
 * optional so the client is forward-compatible when they ship.
 */

import type { EnrollmentMoney, JoinType } from "@/types";

/* ------------------------------------------------------------- config lookups */

export interface ApiLeadSource {
  id: number;
  name: string;
  description?: string | null;
  is_active: boolean;
  /** Protected sources cannot be deleted (staff toggle via PATCH). */
  is_protected: boolean;
}

export interface ApiCampaign {
  id: number;
  name: string;
  source: number | null;
  source_name?: string;
  start_date?: string | null;
  end_date?: string | null;
  budget?: string | null;
  is_active: boolean;
}

export interface ApiLeadStatus {
  id: number;
  name: string;
  color: string;
  sort_order: number;
  is_final: boolean;
  is_active: boolean;
}

export interface ApiLeadPriority {
  id: number;
  name: string;
  color: string;
  sort_order: number;
  is_active: boolean;
}

export interface ApiLeadTag {
  id: number;
  name: string;
  color: string;
  is_active: boolean;
}

/** `/api/learning-modes/` — see lead_app_overview.md §Learning Modes. */
export interface ApiLearningMode {
  id: number;
  name: string;
  code: string;
  is_active: boolean;
}

/** `/api/institutions/` — see lead_app_overview.md §Institutions. */
export interface ApiInstitution {
  id: number;
  name: string;
  code: string;
  address?: string | null;
  phone?: string | null;
  is_active: boolean;
}

/* --------------------------------------------------------------------- lead */

export interface ApiLeadNextFollowup {
  id: number;
  scheduled_at: string;
  purpose: string;
  assigned_to: number;
  assigned_to_name: string;
}

export interface ApiEnrollmentSummary {
  is_enrolled: boolean;
  latest_status: string | null;
  course: string | null;
  batch: string | null;
}

/** A lead's main course, as the API sends it. */
export interface ApiPrimaryCourse {
  id: number;
  name: string;
  price: string | null;
}

/** Where a lead came from (apps/lead/origin.py). */
export type ApiLeadOrigin = "walk_in" | "counseling" | "social" | "website" | "other";

/** One OTJ batch a lead is in, newest first on the lead. */
export interface ApiLeadOtj {
  member: number;
  otj_batch: number;
  otj_batch_name: string;
  partner: number;
  partner_name: string;
  fee: string;
}

export interface ApiLead {
  id: number;
  /** Where the lead came from: Walk-in, Online counseling, Social, Website or Other. */
  origin?: ApiLeadOrigin;
  /** Joins as Normal (default), JRP or OTJ: the listed fee follows it. */
  join_type?: JoinType;
  join_type_display?: string;
  /** JRP only: the batch picked at Add student (a course batch of primary_course). */
  preferred_batch?: number | null;
  preferred_batch_name?: string | null;
  /** The OTJ batches the lead is in, newest first; empty for leads that aren't OTJ. */
  otj?: ApiLeadOtj[];
  /** Future — see lead-additional.md §6. */
  reference_number?: string | null;
  /** Blank when only a username or phone was given. */
  full_name: string;
  username: string | null;
  phone: string;
  secondary_phone: string | null;
  email: string | null;
  address: string | null;
  lead_score: number;
  expected_revenue: string | null;
  next_followup_at: string | null;
  last_contact_at: string | null;
  /** First answer to the lead: a logged call, a follow-up or an enquiry added by staff. */
  responded_at?: string | null;
  /** In Dead leads until brought back. */
  dead_at?: string | null;
  dead_reason?: string;
  dead_by?: number | null;
  dead_by_name?: string | null;
  /** Not interested or Interested in next batch ("" otherwise), until brought back. */
  parked_as?: ApiLeadParked | "";
  parked_at?: string | null;
  parked_by_name?: string | null;
  /** Interested in next batch: the batch they wait for and its follow-up (null when none). */
  next_batch?: ApiLeadNextBatch | null;
  /** The last action picked on a call or follow-up (Settings › Actions). */
  action?: number | null;
  action_name?: string | null;
  action_kind?: ApiLeadActionKind | null;
  action_at?: string | null;
  /** From the old Google Sheet: when the person last enquired there (Ledger). */
  ledger_at?: string | null;
  /** On Ledger: from the sheet and nobody has answered it yet. */
  on_ledger?: boolean;
  /** How many rows of the old sheet the lead has. */
  sheet_rows_count?: number;
  /** Lead list only: the newest call and how many there are. */
  last_call_at?: string | null;
  last_call_outcome?: string | null;
  calls_count?: number;
  /** Lead list only: the newest activity other than a call. */
  last_activity_at?: string | null;
  last_activity_type?: string | null;
  last_activity_detail?: string | null;
  notes: string | null;
  is_converted: boolean;
  converted_at: string | null;
  is_archived?: boolean;
  is_deleted?: boolean;
  deleted_at?: string | null;
  deleted_by?: number | null;
  created_at: string;
  updated_at: string;

  // location
  province?: number | null;
  province_name?: string;
  city?: number | null;
  city_name?: string;
  landmark?: string | null;
  heard_from?: string | null;
  visited_office?: boolean;

  // FK ids
  source: number | null;
  campaign: number | null;
  priority: number | null;
  status: number | null;
  assigned_counselor: number | null;
  /** Nested on read ({id, name, price}); written as an id. */
  primary_course: ApiPrimaryCourse | null;
  created_by: number | null;
  updated_by: number | null;
  tags: number[];
  /** The tags with names and colours, for the pills. */
  tag_list?: { id: number; name: string; color: string }[];

  custom_data?: Record<string, unknown>;

  // B2B: the lead is an organization.
  sector?: number | null;
  sector_name?: string | null;
  website?: string;
  /** Lead list only. */
  contacts_count?: number;
  /** Lead list only: the first contact person. */
  first_contact?: ApiFirstContact | null;
  /** Lead list only (B2B): visits, the newest visit's date, trainings not cancelled. */
  visits_count?: number;
  last_visit_at?: string | null;
  trainings_count?: number;
  /** Lead list only: the newest email to the lead (sent or on its way). */
  last_emailed_at?: string | null;
  enrollment_summary?: ApiEnrollmentSummary | null;

  // denormalized read-only labels (present on detail; may be partial on list)
  status_name?: string;
  status_color?: string;
  priority_name?: string;
  priority_color?: string;
  source_name?: string;
  campaign_name?: string;
  assigned_counselor_name?: string;
  created_by_name?: string;
  updated_by_name?: string | null;
  call_count?: number;
  next_followup?: ApiLeadNextFollowup | null;
}

/** Writable payload for POST/PATCH /api/leads/. */
export interface ApiLeadPayload {
  full_name?: string;
  username?: string | null;
  phone?: string | null;
  /** Save even when another lead has this phone number. */
  allow_duplicate_phone?: boolean;
  secondary_phone?: string | null;
  email?: string | null;
  address?: string | null;
  expected_revenue?: string | null;
  notes?: string | null;
  source?: number | null;
  campaign?: number | null;
  priority?: number | null;
  status?: number | null;
  assigned_counselor?: number | null;
  primary_course?: number | null;
  province?: number | null;
  city?: number | null;
  landmark?: string | null;
  heard_from?: string | null;
  visited_office?: boolean;
  tags?: number[];
  custom_data?: Record<string, unknown>;
  /** B2B: the organization's sector and website. */
  sector?: number | null;
  website?: string;
  /** Normal, JRP or OTJ. */
  join_type?: JoinType;
  /** JRP only: a not-closed batch of primary_course. Cleared by the server when either changes. */
  preferred_batch?: number | null;
}

/* ----------------------------------------------------------- nested records */

/** A WhatsApp call uses no call minutes. */
export type ApiCallDirection = "inbound" | "outbound" | "whatsapp";

export interface ApiLeadCall {
  id: number;
  lead: number;
  /** A call logged on a refund case: its id, and who was called. */
  refund_case?: number | null;
  contact?: "student" | "parent" | "other";
  call_timestamp: string;
  direction: ApiCallDirection;
  /** User FK id of who made the call (backend requires it). */
  caller: number | string | null;
  caller_name?: string;
  phone_number: string | null;
  duration_seconds: number | null;
  /** The status picked as the outcome, by name (older calls: a code like no_answer). */
  outcome: string | null;
  /** Write only: the lead status picked as the outcome; it becomes the lead's status. */
  status?: number | null;
  notes: string | null;
  recording_url: string | null;
  /** The uploaded recording, played at calls/{id}/recording/. */
  recording?: ApiCallRecording | null;
  next_followup_at: string | null;
  next_action: string | null;
  /** The action picked (Settings › Actions); it becomes the lead's action. */
  action?: number | null;
  action_name?: string | null;
  /** Write only: with the next-batch action, the batch they wait for. */
  next_batch?: ApiNextBatchBody;
  /** Write only: the lead's main course becomes this one. */
  switch_course?: number | null;
  /** In the reply when switch_course was sent: the new main course. */
  primary_course?: number | null;
  created_by?: number | null;
  created_by_name?: string;
  created_at: string;
}

export interface ApiCallRecording {
  id: number;
  content_type: string;
  size_bytes: number;
  duration_seconds: number;
  created_by: number | null;
  created_at: string;
}

export type ApiActivityType =
  | "call"
  | "whatsapp"
  | "note"
  | "meeting"
  | "status_change"
  | "assignment_change"
  | "demo_class"
  | "payment"
  | "enrollment";

export interface ApiLeadActivity {
  id: number;
  lead: number;
  activity_type: ApiActivityType;
  title: string;
  description: string | null;
  activity_at: string;
  performed_by?: number | null;
  performed_by_name?: string | null;
  created_by?: number | null;
  created_by_name?: string;
  created_at?: string;
}

export type ApiFollowupStatus = "pending" | "completed" | "missed" | "cancelled";

/**
 * The remarks shown on a follow-up row (read-only). `remarks` is the first
 * with text of: the note made on completing it, the note of the call that set
 * it, the lead's newest call note, the lead's notes.
 */
export interface ApiFollowupRemarks {
  remarks?: string;
  remarks_source?: "followup" | "call" | "last_call" | "lead" | null;
  /** Who wrote it (not for the lead's notes). */
  remarks_by?: string | null;
  /** When, ISO (not for the lead's notes). */
  remarks_at?: string | null;
  call_notes?: string | null;
  last_call_notes?: string | null;
  lead_notes?: string | null;
}

export interface ApiFollowup extends ApiFollowupRemarks {
  id: number;
  lead: number;
  assigned_to: number | null;
  assigned_to_name?: string;
  scheduled_at: string;
  purpose: string | null;
  /** Set on payment follow-ups made by the reminder job. */
  enrollment?: number | null;
  enrollment_course_name?: string | null;
  reminder_at: string | null;
  status: ApiFollowupStatus;
  completed_at?: string | null;
  notes?: string | null;
  /** The logged call this follow-up came from. */
  call?: number | null;
  /** The number to call when it is not the lead's phone (the one that call was on). */
  phone?: string;
  created_by_name?: string | null;
  created_at?: string;
  /** How many times it was missed and moved to the next day, and the day it was first due. */
  missed_count?: number;
  missed_since?: string | null;
  /** Set when it was cancelled (cleared if it is reopened). */
  cancel_reason?: string | null;
  cancelled_by?: number | null;
  cancelled_by_name?: string | null;
  cancelled_at?: string | null;
}

/**
 * Which batch an "Interested in next batch" lead waits for: a batch that exists,
 * or the day one starts (and its course; the lead's when left out).
 */
export type ApiNextBatchBody = { course_batch: number } | { start_date: string; course?: number };

/** A lead's `next_batch` on read: the batch (null when not made yet), its start and the follow-up a week before. */
export interface ApiLeadNextBatch {
  id: number;
  course_batch: number | null;
  course_batch_name: string | null;
  course: number | null;
  course_name: string | null;
  start_date: string | null;
  followup: number | null;
  followup_at: string | null;
  followup_status: string | null;
}

/** The lead tabs beside Dead leads. */
export type ApiLeadParked = "not_interested" | "next_batch";

/** What an action does: "" is a tag only. */
export type ApiLeadActionKind = "" | ApiLeadParked | "enrolled";

/** An action in Settings › Actions (GET /api/lead-actions/). */
export interface ApiLeadAction {
  id: number;
  name: string;
  kind: ApiLeadActionKind;
  /** A tab on the Leads page. */
  show_on_leads: boolean;
  position: number;
  /** How many leads have it now. */
  leads: number;
}

/** What comes after a follow-up is completed. */
export type ApiFollowupNext = "follow_up" | "student" | "dead" | ApiLeadParked | "done";

/** POST /api/leads/{lead}/followups/{id}/complete/ */
export interface ApiCompleteFollowupBody {
  next: ApiFollowupNext;
  /** What happened. */
  notes?: string;
  /** The lead's new status id, if it changes. */
  status?: number | null;
  /** next = follow_up */
  scheduled_at?: string;
  reminder_at?: string | null;
  purpose?: string | null;
  /** next = dead */
  dead_reason?: string;
  /** How long they talked: logs a call of that length. */
  talk_seconds?: number;
  /** The action picked (Settings › Actions). */
  action?: number | null;
  /** next = next_batch (or a next-batch action): the batch they wait for. */
  next_batch?: ApiNextBatchBody;
}

export interface ApiCompleteFollowupResult {
  followup: ApiFollowup;
  next_followup: ApiFollowup | null;
  lead: {
    id: number;
    status: number | null;
    dead_at: string | null;
    parked_as: ApiLeadParked | "";
    is_converted: boolean;
    action: number | null;
  };
}

export interface ApiLeadDocument {
  id: number;
  lead: number;
  document_type: string;
  file: string;
  created_at?: string;
}

export type ApiInterestLevel = "high" | "medium" | "low";

export type ApiEnquiryStage = "new" | "contacted" | "interested" | "won" | "lost";

export type ApiLostReason =
  | "too_expensive"
  | "other_institute"
  | "timing"
  | "not_reachable"
  | "not_interested"
  | "other";

/** An enquiry: one person asking about one course, with its own stage. */
export interface ApiCourseInterest {
  id: number;
  lead: number;
  course: number | null;
  course_name?: string;
  about?: string;
  description?: string;
  is_primary: boolean;
  interest_level: ApiInterestLevel;
  created_at?: string;
  updated_at?: string;
  stage?: ApiEnquiryStage;
  stage_display?: string;
  stage_changed_at?: string;
  counselor?: number | null;
  counselor_name?: string | null;
  source?: number | null;
  source_name?: string | null;
  lost_reason?: ApiLostReason | null;
  lost_reason_display?: string | null;
  lost_note?: string;
  lost_at_stage?: ApiEnquiryStage | null;
  lost_at_stage_display?: string | null;
  enrollment?: number | null;
  created_by?: number | null;
  created_by_name?: string | null;
}

export interface ApiEnquiryStageChange {
  id: number;
  from_stage: ApiEnquiryStage;
  from_stage_display: string;
  to_stage: ApiEnquiryStage;
  to_stage_display: string;
  note: string;
  changed_by: number | null;
  changed_by_name: string | null;
  created_at: string;
}

export type ApiEnrollmentStatus =
  | "pending"
  | "confirmed"
  | "active"
  | "completed"
  | "cancelled"
  | "dropped_out"
  | "transferred";

export interface ApiEnrollment {
  id: number;
  lead?: number;
  lead_name?: string;
  course: number;
  course_name?: string;
  student: number | null;
  student_name?: string | null;
  /** The money batch: the batch first joined. Fees count here; fixed once confirmed. */
  batch: number | null;
  batch_name?: string | null;
  /** Where the student sits now. null = not in a batch (paused, left or not placed). */
  current_batch?: number | null;
  current_batch_name?: string | null;
  /** The batch shift (CourseBatchShift id) they sit in, or picked before Confirm. */
  shift?: number | null;
  shift_name?: string | null;
  /** seated = in a batch now; paused; none = never placed, or left. */
  seat_state?: ApiSeatState;
  /** Seat history, newest first. */
  placements?: ApiPlacement[];
  /** What is due, oldest first, with what is paid on each. Empty while pending. */
  due_dates?: ApiDueRow[];
  /** An active course-fee invoice exists. */
  has_fee_invoice?: boolean;
  /** The Teams licence the student holds now, or null. */
  teams_licence?: {
    id: number;
    teams_account: number | null;
    account: string;
    assigned_at: string;
    paused_at?: string | null;
    details_sent_at?: string | null;
    details_sent_to?: string;
    state: ApiTeamsState;
    state_label: string;
    reason: string;
    /** The email has the VS Code guide. */
    is_coding?: boolean;
    has_password?: boolean;
  } | null;
  /** The course is ticked Coding. */
  course_is_coding?: boolean;
  /** The student's fee page, once the enrollment is confirmed; else "". */
  fee_link?: string;
  enrollment_date: string | null;
  status: ApiEnrollmentStatus;
  listed_fee: string;
  standard_discount: string;
  additional_discount: string;
  agreed_amount: string;
  remarks: string | null;
  total_paid: string;
  /** Sums of the money entries (see ApiAdjustment). */
  extra_charges_total?: string;
  discounts_total?: string;
  write_offs_total?: string;
  refunds_total?: string;
  /** agreed + extra charges - discounts - write-offs - paid + refunds. Below 0 = credit. */
  remaining_amount: string;
  /** Payments recorded but not confirmed yet. Still in remaining_amount, but a new payment can't use this part. */
  pending_total: string;
  is_full_paid: boolean;
  /** The agent the sale counts for. Fixed at confirm; then only Change agent moves it. */
  sold_by?: number | null;
  sold_by_name?: string | null;
  /** The day of the sale. */
  confirmed_at?: string | null;
  /** Normal, JRP or OTJ; fixed once confirmed (Change course changes it). */
  join_type?: JoinType;
  join_type_display?: string;
  /** A repeat seat: the same course again in another batch, with no fee of its own. */
  is_repeat?: boolean;
  /** Repeat seat only: the first enrollment, which holds the money. */
  repeat_of?: number | null;
  repeat_of_batch_name?: string | null;
  /**
   * A free repeat seat of someone who enrolled before the CRM (Ledger › Repeat batch):
   * is_repeat with no repeat_of. It takes no payments or money entries.
   */
  ledger_repeat?: boolean;
  /** On a first enrollment: its live repeat seats. */
  repeats?: ApiRepeatSeat[];
  /** Made by Change course: the old enrollment. */
  changed_from?: number | null;
  changed_from_course_name?: string | null;
  /** On an old enrollment: the one Change course made, or null. */
  changed_to?: { id: number; course: number; course_name: string } | null;
  /** Paid on the earlier course and counted here (already in remaining_amount). */
  credits_total?: string;
  /** On the old enrollment: the part of its fee dropped when the student left. */
  moved_out_total?: string;
  /** OTJ enrollment: the partner and OTJ batch, else null. */
  otj?: { member: number; otj_batch: number; otj_batch_name: string; partner: number; partner_name: string } | null;
  created_by?: number | null;
  created_by_name?: string;
  updated_by?: number | null;
  created_at?: string;
  updated_at?: string;
}

/** GET /students/{id}/delete-check/: what deleting the student removes. */
export interface ApiStudentDeleteCheck {
  student: number;
  name: string;
  enrollments: number;
  payments: number;
  invoices: number;
  money_entries: number;
  certificates: number;
  placements: number;
  documents: number;
}

export interface ApiRepeatSeat {
  id: number;
  batch: number | null;
  batch_name: string | null;
  status: ApiEnrollmentStatus;
}

/** GET /leads/{lead}/enrollments/course-check/?course=: does the person take this course already? */
export interface ApiCourseCheck {
  course: number;
  /** "repeat": add a repeat seat on enrollments[0]; "new": the normal convert. */
  suggest: "repeat" | "new";
  enrollments: {
    id: number;
    status: ApiEnrollmentStatus;
    join_type: JoinType;
    batch: number | null;
    batch_name: string | null;
    current_batch: number | null;
    current_batch_name: string | null;
    money: EnrollmentMoney;
  }[];
}

/** POST …/enrollments/{id}/repeat/ */
/** POST /leads/{id}/ledger-repeat/: a free repeat seat for someone the old sheet shows as Enrolled. */
export interface ApiLedgerRepeatBody {
  batch: number;
  shift?: number | null;
  reason?: string;
  started_on?: string | null;
}

export interface ApiRepeatBody {
  batch: number;
  shift?: number | null;
  reason?: string;
  started_on?: string | null;
}

/** GET …/enrollments/{id}/change-course-preview/: what Change course would do with the money. */
export interface ApiChangeCoursePreview {
  join_type: JoinType;
  old_fee: string;
  paid: string;
  listed: string;
  standard_discount: string;
  additional_discount: string;
  net: string;
  credit: string;
  left_to_pay: string;
  moved_out: string;
  extra_on_old: string;
}

export interface ApiChangeCourseParams {
  course: number;
  join_type?: JoinType;
  standard_discount?: string;
  additional_discount?: string;
}

/** POST …/enrollments/{id}/change-course/ */
export interface ApiChangeCourseBody extends ApiChangeCourseParams {
  batch?: number | null;
  shift?: number | null;
  due_dates?: ApiDuePart[];
  reason: string;
}

export type ApiSeatState = "seated" | "paused" | "none";

export type ApiDueStatus = "paid" | "part_paid" | "due" | "late";

/** One payment reminder sent for an enrollment (lead.ReminderLog). */
export interface ApiReminderLog {
  id: number;
  due_on: string;
  amount: string;
  step: "before_due" | "due_today" | "late" | "call";
  step_display: string;
  channel: "email" | "sms" | "whatsapp" | "follow_up";
  channel_display: string;
  sent_to: string;
  status: "sending" | "sent" | "failed" | "skipped";
  status_display: string;
  error: string;
  followup: number | null;
  /** The SMS / WhatsApp message it sent; null for email and follow-up rows. */
  message: number | null;
  created_at: string;
}

/** One row of services.due_rows(): a part of the plan, or an extra charge. */
export interface ApiDueRow {
  kind: "part" | "extra_charge";
  /** null = no due date set (enrollments confirmed before due dates existed). */
  due_on: string | null;
  amount: string;
  paid: string;
  left: string;
  status: ApiDueStatus;
  days_late: number;
}

/** One due date sent to Confirm or Change due dates. */
export interface ApiDuePart {
  due_on: string;
  amount: string;
}

/** One seat change — mirrors lead.Placement.Kind. */
export type ApiPlacementKind = "join" | "move" | "pause" | "resume" | "leave";

/** One row of an enrollment's seat history. Rows are only added, never edited. */
export interface ApiPlacement {
  id: number;
  kind: ApiPlacementKind;
  kind_display: string;
  /** The batch sat in from this row on; null for pause and leave. */
  course_batch: number | null;
  course_batch_name: string | null;
  /** Where the student came from (move, resume) or left (pause, leave). */
  from_batch: number | null;
  from_batch_name: string | null;
  started_on: string;
  reason: string;
  created_by: number | null;
  created_by_name: string | null;
  created_at: string;
}

/** The four seat actions on an enrollment. */
export type ApiSeatAction = "join" | "move" | "pause" | "resume" | "change-shift";

export interface ApiSeatActionBody {
  /** Needed for join, move and resume. */
  batch?: number;
  /** The batch's shift (CourseBatchShift id); needed when it has more than one. */
  shift?: number;
  /** Needed for move, pause and resume (optional for join). */
  reason: string;
  /** Day the change takes effect; today if left out. */
  started_on?: string;
}

export interface ApiEnrollmentPayload {
  course?: number;
  student?: number | null;
  batch?: number | null;
  /** The batch's shift (CourseBatchShift id), picked with the batch. */
  shift?: number | null;
  enrollment_date?: string | null;
  status?: ApiEnrollmentStatus;
  listed_fee?: string;
  standard_discount?: string;
  additional_discount?: string;
  agreed_amount?: string;
  remarks?: string | null;
  /** The agent the sale counts for; while pending only. */
  sold_by?: number | null;
  /** Normal, JRP or OTJ; left out, the lead's own. */
  join_type?: JoinType;
}

/** Query params for GET /api/leads/{lead}/enrollments/. */
export interface EnrollmentListParams {
  course?: number;
  status?: ApiEnrollmentStatus | string;
  /** Batch **name** (per the API guide), not the FK id. */
  batch?: string;
  enrollment_date__gte?: string;
  enrollment_date__lte?: string;
  /** `id`, `enrollment_date`, `status` (prefix `-` to reverse). */
  ordering?: string;
  page?: number;
  page_size?: number;
  join_type?: JoinType;
  /** Comma-separated, e.g. "jrp,otj". */
  join_type__in?: string;
  is_repeat?: boolean;
}

export type ApiPaymentStatus = "pending" | "successful" | "failed" | "refunded" | "voided";
export type ApiPaymentMethod = "cash" | "esewa" | "khalti" | "bank_transfer" | "card" | "connectips" | "fonepay";

/** `/api/payment-accounts/`: where money is received (set on Settings). */
export interface ApiPaymentAccount {
  id: number;
  name: string;
  is_active: boolean;
}

/** The payment taken with Confirm when nothing is paid yet. */
export interface ApiFirstPayment {
  amount: string;
  account: number;
  transaction_reference?: string;
}

export interface ApiPayment {
  id: number;
  enrollment?: number;
  amount: string;
  payment_date: string;
  payment_method: ApiPaymentMethod | null;
  account?: number | null;
  /** The account's name; the method's name on a payment from before accounts. */
  account_name?: string;
  transaction_reference: string | null;
  status: ApiPaymentStatus;
  notes: string | null;
  received_by?: number | null;
  received_by_name?: string;
  /** Set when the payment was voided (with a required reason). */
  void_reason?: string | null;
  voided_by?: number | null;
  voided_by_name?: string | null;
  voided_at?: string | null;
  /** Number of the payment's active receipt; null when it has none (e.g. it was cancelled). */
  receipt_number?: string | null;
  /** The correction waiting for a second person, if any. */
  waiting_correction?: ApiPaymentWaitingCorrection | null;
  /** My own correction when it was rejected; null for everyone else. */
  rejected_correction?: ApiPaymentRejectedCorrection | null;
  /** An edit from before corrections, still waiting. */
  pending_change?: ApiPaymentPendingChange | null;
  /** How many edits were applied to it. */
  edit_count?: number;
  created_at?: string;
}

/** The fields of a payment that can be edited. */
export interface ApiPaymentEditFields {
  amount?: string;
  payment_date?: string;
  account?: number;
  account_name?: string;
  transaction_reference?: string | null;
  notes?: string | null;
}

/** The edit waiting on a payment (on the payment rows). */
export interface ApiPaymentPendingChange {
  id: number;
  after: ApiPaymentEditFields;
  /** Ready-made lines, e.g. "Amount: NPR 5,000 → NPR 7,000". */
  summary: string[];
  reason: string;
  requested_by: number | null;
  requested_by_name: string | null;
  created_at: string;
}

/** The correction waiting on a payment (on the payment rows). */
export interface ApiPaymentWaitingCorrection {
  id: number;
  /** Ready-made lines, e.g. "Amount: NPR 5,000 → NPR 7,000". */
  summary: string[];
  reason: string;
  requested_by: number | null;
  requested_by_name: string | null;
  created_at: string;
}

/** My rejected correction on a payment, until it is asked about again. */
export interface ApiPaymentRejectedCorrection {
  id: number;
  summary: string[];
  reason: string;
  reject_reason: string;
  decided_by_name: string | null;
  decided_at: string | null;
}

/** POST …/payments/{id}/request-correction/: only the fields that change, plus the reason. */
export type ApiPaymentCorrectionBody = Omit<ApiPaymentEditFields, "account_name"> & { reason: string };

export type ApiPaymentCorrectionStatus = "waiting" | "approved" | "rejected" | "outdated" | "withdrawn";

/** A request to correct a payment, which someone else decides: GET /api/payment-corrections/. */
export interface ApiPaymentCorrection {
  id: number;
  /** null: the payment was deleted since. */
  payment: number | null;
  enrollment: number;
  lead: number;
  lead_name: string;
  course_name: string;
  /** The payment as it was when this was asked. */
  original_amount: string;
  original_payment_date: string;
  original_account: number | null;
  original_account_name: string;
  original_transaction_reference: string | null;
  original_notes: string | null;
  /** The values asked for; the same as the original where nothing changes. */
  requested_amount: string;
  requested_payment_date: string;
  requested_account: number | null;
  requested_account_name: string;
  requested_transaction_reference: string | null;
  requested_notes: string | null;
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
  updated_at: string;
  /** Waiting, I may approve corrections, and I didn't ask for this one. */
  can_decide: boolean;
  can_withdraw: boolean;
}

export interface PaymentCorrectionListParams {
  status?: ApiPaymentCorrectionStatus;
  lead?: number;
  enrollment?: number;
  payment?: number;
  page?: number;
  page_size?: number;
}

export type ApiPaymentChangeStatus = "pending" | "approved" | "rejected" | "cancelled";

/** One edit of a payment from before corrections — GET /api/payment-changes/. */
export interface ApiPaymentChange {
  id: number;
  payment: number;
  enrollment: number;
  lead: number;
  lead_name: string;
  course_name: string | null;
  payment_amount: string;
  payment_status: ApiPaymentStatus;
  before: ApiPaymentEditFields;
  after: ApiPaymentEditFields;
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
  can_cancel: boolean;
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

/** The money entries that can be added by hand. */
export type ApiAdjustmentKind = "extra_charge" | "discount" | "write_off" | "refund";

/** A money entry on an enrollment besides payments. Only ever added, always with a reason. */
export interface ApiAdjustment {
  id: number;
  enrollment: number;
  /** credit ("Paid on earlier course") and moved_out ("Moved to another course") come from Change course. */
  kind: ApiAdjustmentKind | "credit" | "moved_out";
  kind_display: string;
  amount: string;
  reason: string;
  /** Change course entries: the other enrollment and its course. */
  linked_enrollment?: number | null;
  linked_course_name?: string | null;
  created_by: number;
  created_by_name: string | null;
  created_at: string;
}

/** What a reason-trail row records — mirrors EnrollmentHistory.Action. */
export type ApiHistoryAction =
  | "confirm"
  | "join_batch"
  | "cancel"
  | "reinstate"
  | "switch_batch"
  | "pause"
  | "resume"
  | "change_fee"
  | "extra_charge"
  | "discount"
  | "refund"
  | "write_off"
  | "void_payment"
  | "delete_payment"
  | "change_account"
  | "edit_payment"
  | "correct_payment"
  | "cancel_invoice"
  | "change_due_dates"
  | "give_licence"
  | "free_licence"
  | "pause_licence"
  | "resume_licence"
  | "complete"
  | "undo_complete"
  | "change_status";

/** One row of an enrollment's reason trail — GET .../enrollments/{id}/history/. */
export interface ApiEnrollmentHistory {
  id: number;
  enrollment: number;
  action: ApiHistoryAction;
  action_display: string;
  reason: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  performed_by: number;
  performed_by_name: string | null;
  created_at: string;
}

export interface ApiPaymentPayload {
  amount?: string;
  payment_date?: string;
  account?: number;
  transaction_reference?: string | null;
  status?: ApiPaymentStatus;
  notes?: string | null;
  /** More discount given with this payment (needs lead.add_adjustment). */
  discount?: string | null;
  /** Required with discount. */
  discount_reason?: string;
}

/** Query params for GET /api/leads/{lead}/enrollments/{id}/payments/. */
export interface PaymentListParams {
  account?: number | string;
  status?: ApiPaymentStatus | string;
  payment_date__gte?: string;
  payment_date__lte?: string;
  /** `payment_date` (prefix `-` to reverse). */
  ordering?: string;
  page?: number;
  page_size?: number;
}

/* --------------------------------------------------------------- locations */

export interface ApiProvince {
  id: number;
  name: string;
  code?: string;
  is_active: boolean;
}

export interface ApiCity {
  id: number;
  name: string;
  province: number | null;
  province_name?: string;
  is_active: boolean;
}

/* -------------------------------------------- global (cross-lead) list rows */
/* Flat read-only rows from /api/followups/, /api/enrollments/, /api/payments/. */

export interface ApiFollowupListRow extends ApiFollowupRemarks {
  id: number;
  lead: number;
  /** The name to show: the name, else the username, phone or reference. */
  lead_name: string;
  /** The name as saved (blank when there is none) and the username. */
  lead_full_name?: string;
  lead_username?: string | null;
  lead_phone?: string;
  /** The number to call when it is not the lead's phone. */
  phone?: string;
  assigned_to: number | null;
  assigned_to_name?: string;
  scheduled_at: string;
  /** By Nepal days: before today, today, or after today. */
  due?: ApiFollowupDue;
  purpose: string | null;
  status: ApiFollowupStatus;
  enrollment?: number | null;
  enrollment_course_name?: string | null;
  /** The lead's primary course. */
  lead_course_name?: string | null;
  lead_source_name?: string | null;
  lead_origin?: ApiLeadOrigin;
  lead_is_converted?: boolean;
  lead_status?: number | null;
  lead_course?: number | null;
  missed_count?: number;
  missed_since?: string | null;
  /** Set when it was cancelled. */
  cancel_reason?: string | null;
  cancelled_by?: number | null;
  cancelled_by_name?: string | null;
  cancelled_at?: string | null;
}

export type ApiFollowupDue = "overdue" | "today" | "upcoming";

export interface ApiFollowupSummary {
  overdue: number;
  today: number;
  /** Part of upcoming. */
  tomorrow?: number;
  upcoming: number;
  /** Open ones missed at least once (they are in their new day too). */
  missed?: number;
  total: number;
}

export interface ApiPaymentSummary {
  count: number;
  successful_total: string;
}

export interface ApiEnrollmentListRow {
  id: number;
  lead: number;
  lead_name: string;
  student: number | null;
  student_name?: string | null;
  course: number;
  course_name?: string;
  /** The money batch. */
  batch: number | null;
  batch_name?: string | null;
  /** The batch the student sits in now. */
  current_batch?: number | null;
  current_batch_name?: string | null;
  seat_state?: ApiSeatState;
  /** Set only when paused: the day, and the batch they paused out of. */
  paused_on?: string | null;
  paused_from_name?: string | null;
  status: ApiEnrollmentStatus;
  enrollment_date: string | null;
  listed_fee: string;
  agreed_amount: string;
  total_paid: string;
  remaining_amount: string;
  pending_total: string;
  is_full_paid: boolean;
  /** The agent the sale counts for, and the day of the sale. */
  sold_by?: number | null;
  sold_by_name?: string | null;
  confirmed_at?: string | null;
  created_at?: string;
}

export interface ApiPaymentListRow {
  id: number;
  enrollment: number;
  lead: number;
  lead_name: string;
  course_name?: string;
  amount: string;
  payment_date: string;
  payment_method: ApiPaymentMethod | null;
  account?: number | null;
  account_name?: string;
  transaction_reference: string | null;
  status: ApiPaymentStatus;
  received_by?: number | null;
  received_by_name?: string;
  receipt_number?: string | null;
  waiting_correction?: ApiPaymentWaitingCorrection | null;
  /** My own correction when it was rejected; null for everyone else. */
  rejected_correction?: ApiPaymentRejectedCorrection | null;
  pending_change?: ApiPaymentPendingChange | null;
  edit_count?: number;
}

/* ---------------------------------------------------------------- students */

export type ApiStudentStatus = "active" | "inactive" | "graduated" | "dropped" | "transferred";
export type ApiGender = "male" | "female" | "other";

/** One of the last 5 payments returned on the student detail response. */
export interface ApiStudentRecentPayment {
  amount: string;
  payment_date: string;
  payment_method: ApiPaymentMethod | null;
  account_name?: string;
  status: ApiPaymentStatus;
  /** Course display name, not an id. */
  course: string | null;
  transaction_reference: string | null;
}

export interface ApiStudent {
  id: number;
  student_id: string;
  full_name: string;
  phone: string;
  secondary_phone: string | null;
  email: string | null;
  date_of_birth: string | null;
  gender: ApiGender | null;
  address: string | null;
  city: string | null;
  state: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  guardian_relation: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  enrolled_at: string | null;
  status: ApiStudentStatus;
  photo_url: string | null;
  notes: string | null;
  source: number | null;
  lead: number | null;
  assigned_counselor: number | null;
  created_by?: number | null;
  updated_by?: number | null;
  created_at: string;
  updated_at: string;
  // denormalized
  source_name?: string;
  assigned_counselor_name?: string;
  created_by_name?: string;
  updated_by_name?: string | null;
  document_count?: number;

  /* Payment summary — detail response only (GET /api/students/{id}/). */
  /** Sum of successful payments across every enrollment; null without the enrollment right. */
  total_paid?: string | null;
  enrollment_count?: number;
  recent_payments?: ApiStudentRecentPayment[];
}

export interface ApiStudentPayload {
  full_name?: string;
  phone?: string;
  secondary_phone?: string | null;
  email?: string | null;
  date_of_birth?: string | null;
  gender?: ApiGender | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  guardian_name?: string | null;
  guardian_phone?: string | null;
  guardian_relation?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  source?: number | null;
  lead?: number | null;
  assigned_counselor?: number | null;
  enrolled_at?: string | null;
  status?: ApiStudentStatus;
  photo_url?: string | null;
  notes?: string | null;
}

/** File attached to a student profile — `/api/students/{id}/documents/`. */
export interface ApiStudentDocument {
  id: number;
  student?: number;
  document_type: string;
  /** Uploaded file URL (see upload_api_guide.md). */
  file: string;
  created_at?: string;
}

/* ------------------------------------------------------------------ upload */

export interface ApiUpload {
  key: string;
  url: string;
  filename: string;
  size: number;
}

/* ------------------------------------------------------------ Teams licences */

/** Worked out from the student's enrollment. Retired accounts are not counted. */
export type ApiTeamsState = "ready" | "in_use" | "safe_to_remove" | "action_required" | "retired";

export interface ApiTeamsLicence {
  id: number;
  enrollment: number;
  lead: number;
  name: string;
  student_id: string | null;
  course_name: string;
  /** The batch the student sits in now. */
  batch_name: string | null;
  teams_account: number | null;
  account: string;
  assigned_by: number;
  assigned_by_name: string;
  assigned_at: string;
  released_at: string | null;
  released_by: number | null;
  released_by_name: string | null;
  release_reason: string | null;
  /** Set while the student is paused. */
  paused_at: string | null;
  details_sent_at: string | null;
  details_sent_to: string;
  /** Null once taken back. */
  state: { state: ApiTeamsState; label: string; reason: string } | null;
  /** The student's own email (where the sign-in goes). */
  student_email: string;
  /** The email has the VS Code guide. */
  is_coding: boolean;
  /** The Teams password is saved (Resend uses it). */
  has_password: boolean;
  /** Only when sign-in details were emailed with this request. */
  email?: { status: "sent" | "failed" | "skipped" | "queued"; to: string; error: string };
}

export interface ApiTeamsAccountLicence {
  id: number;
  enrollment?: number;
  enrollment_status?: ApiEnrollmentStatus;
  lead?: number;
  student_id?: string | null;
  name?: string;
  email?: string | null;
  course_name?: string;
  batch_name?: string | null;
  assigned_at?: string;
  assigned_by_name?: string | null;
  paused_at?: string | null;
  details_sent_at?: string | null;
  details_sent_to?: string;
}

export interface ApiTeamsAccount {
  id: number;
  email: string;
  is_active: boolean;
  state: ApiTeamsState;
  state_label: string;
  reason: string;
  retired_at: string | null;
  licence: ApiTeamsAccountLicence | null;
}

export interface ApiTeamsAccountParams {
  state?: ApiTeamsState;
  search?: string;
}

export interface ApiTeamsSummary {
  /** Active accounts. */
  total: number;
  ready: number;
  in_use: number;
  safe_to_remove: number;
  action_required: number;
  retired: number;
}

export interface ApiTeamsLicenceParams {
  page?: number;
  page_size?: number;
  search?: string;
  /** true: in use now; false: freed. */
  open?: boolean;
  enrollment?: number;
  batch?: number;
  student?: number;
}

/** B2B: an organization's first contact person, on the list. */
export interface ApiFirstContact {
  id: number;
  name: string;
  designation: string;
  phone: string;
  email: string;
}

/** Where a lead found by phone is: its tab, or a student. */
export type ApiPhoneMatchState =
  | "new"
  | "responded"
  | "ledger"
  | "dead"
  | "not_interested"
  | "next_batch"
  | "archived"
  | "student";

/** A lead found by phone number, with the fields the New lead form can put on it. */
export interface ApiPhoneMatch {
  id: number;
  reference_number: string;
  full_name: string;
  username: string | null;
  phone: string | null;
  secondary_phone: string | null;
  email: string | null;
  address: string | null;
  landmark: string | null;
  heard_from: string | null;
  visited_office: boolean;
  assigned_counselor: number | null;
  counselor_name: string | null;
  status_name: string | null;
  is_converted: boolean;
  is_archived: boolean;
  state: ApiPhoneMatchState;
  created_at: string;
  enquiries: {
    id: number;
    course: number | null;
    course_name: string | null;
    stage: ApiEnquiryStage;
    stage_display: string;
  }[];
}


/** POST /leads/{id}/enquired-again/: the New lead form put on the lead it found. */
export interface ApiEnquiredAgain {
  /** Lead fields to save, as an edit of the lead. */
  updates?: Partial<
    Pick<
      ApiLeadPayload,
      "full_name" | "username" | "email" | "secondary_phone" | "address" | "landmark" | "heard_from" | "visited_office"
    >
  >;
  /** A new enquiry for each. */
  courses?: number[];
  source?: number | null;
  note?: string;
  /** Dead, set aside or archived: back to Responded. */
  bring_back?: boolean;
}

/** A voice note on an enquiry. The recording plays from voice-notes/{id}/audio/. */
export interface ApiVoiceNote {
  id: number;
  lead: number;
  enquiry: number | null;
  course_name: string | null;
  content_type: string;
  size_bytes: number;
  duration_seconds: number;
  note: string;
  created_by: number | null;
  created_by_name: string | null;
  created_at: string;
}

export type ApiTimelineKind =
  | "lead"
  | "enquiry"
  | "call"
  | "note"
  | "follow_up"
  | "voice_note"
  | "enrollment"
  | "batch"
  | "money"
  | "teams"
  | "reminder"
  | "document"
  | "email"
  /** B2B: a contact person added, changed or removed. */
  | "contact"
  /** B2B: a visit (meeting, workshop, MOU…). */
  | "visit"
  /** B2B: a training sold to the organization. */
  | "training"
  /** A Bucket list task linked to the lead: added, done. */
  | "task"
  /** Added to or removed from an OTJ batch, its fee, its course seat. */
  | "otj"
  /** An SMS or WhatsApp message: "SMS sent", "WhatsApp not sent", "SMS waiting"… */
  | "message"
  /** An automation ran after a call or follow-up: "Automation: Switched off". */
  | "automation";

/** One row of a lead's full history (GET /leads/{id}/timeline/). */
export interface ApiTimelineItem {
  id: string;
  kind: ApiTimelineKind;
  at: string;
  title: string;
  detail: string;
  by: string | null;
  course: string | null;
  enrollment: number | null;
  enquiry: number | null;
  voice_note: number | null;
  /** The call's id when the call has a recording. */
  call_recording?: number | null;
  /** An email written to the lead: open it at leads/{id}/emails/{email}/. */
  email?: number | null;
  /** An SMS / WhatsApp message (kind "message"): its id and channel; null on other kinds. */
  message?: number | null;
  channel?: "sms" | "whatsapp" | null;
  /** kind "automation": the run's id. */
  automation_run?: number | null;
  amount: string | null;
  duration_seconds: number | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

/* ------------------------------------------------------- import / export */

export type ApiLeadFileType = "csv" | "xlsx";

/** The import file, what to do with duplicates, and defaults for blank cells (ids). */
export interface ApiLeadImportOptions {
  file: File;
  duplicates?: "skip" | "import";
  default_source?: number;
  default_status?: number;
  default_priority?: number;
  default_course?: number;
  default_counselor?: number;
}

export interface ApiLeadImportMatch {
  id: number;
  reference_number: string;
  full_name: string;
}

export interface ApiLeadImportRow {
  /** Row number in the file (the header is row 1). */
  row: number;
  status: "ready" | "duplicate" | "error";
  full_name: string;
  phone: string;
  email: string;
  course: string;
  counselor: string;
  errors: string[];
  warnings: string[];
  /** Leads already in the CRM with this phone. */
  matches: ApiLeadImportMatch[];
  /** An earlier row of the file with the same phone. */
  same_as_row: number | null;
}

export interface ApiLeadImportPreview {
  file_name: string;
  total: number;
  ready: number;
  duplicates: number;
  errors: number;
  columns: { header: string; column: string }[];
  ignored: string[];
  rows: ApiLeadImportRow[];
}

export interface ApiLeadImportResultRow {
  row: number;
  full_name: string;
  status: "created" | "skipped" | "failed";
  message?: string;
  lead_id?: number;
  reference_number?: string;
}

export interface ApiLeadImportResult {
  file_name: string;
  created: number;
  skipped: number;
  failed: number;
  rows: ApiLeadImportResultRow[];
}

/** One row of the old Google Sheet of enquiries, every column as [name, value]. */
export interface ApiLeadSheetRow {
  id: number;
  sheet: string;
  submitted_at: string | null;
  course_name: string;
  call_status: string;
  highlight: string;
  enrollment_status: string;
  columns: [string, string][];
  imported_at: string;
  /** The last change from the Ledger's Edit; null for rows never edited. */
  edited_by?: number | null;
  edited_by_name?: string | null;
  edited_at?: string | null;
  /** Every change, oldest first: each field maps to [old, new]. */
  edits?: ApiLeadSheetRowEdit[];
}

export interface ApiLeadSheetRowEdit {
  at: string;
  by: number | null;
  by_name: string | null;
  changes: Partial<Record<"course_name" | "call_status" | "enrollment_status" | "remarks", [string, string]>>;
}

/** PATCH a sheet row: only what changes. `remarks` is the row's Remarks column. */
export interface ApiLeadSheetRowBody {
  course_name?: string;
  call_status?: string;
  /** "Enrolled", "Not Enrolled" or "". Enrolled lets them repeat a batch for free. */
  enrollment_status?: string;
  remarks?: string;
}

/** A lead on Ledger, with its newest sheet row. */
export interface ApiLedgerLead {
  id: number;
  reference_number: string;
  full_name: string;
  phone: string | null;
  secondary_phone: string | null;
  email: string | null;
  address: string | null;
  primary_course: number | null;
  primary_course_name: string | null;
  assigned_counselor: number | null;
  assigned_counselor_name: string | null;
  heard_from: string | null;
  custom_data: Record<string, unknown>;
  created_at: string;
  /** The sheet date; null on an OTJ row. */
  ledger_at: string | null;
  /** The Date column: the sheet date, or when the lead's OTJ batch was completed. */
  ledger_date?: string | null;
  /** "sheet": from the old sheet; "otj": a student of a completed OTJ batch. */
  ledger_source?: "sheet" | "otj";
  /** The completed OTJ batch; null for sheet leads. */
  otj?: {
    member: number;
    otj_batch: number;
    otj_batch_name: string;
    partner: number;
    partner_name: string;
    completed_at: string | null;
  } | null;
  is_student?: boolean;
  sheet: ApiLeadSheetRow | null;
  sheet_rows_count: number;
  /** The old sheet says Enrolled: they joined before the CRM and can repeat a batch for free. */
  can_repeat?: boolean;
}

export interface ApiLedgerOption {
  value: string;
  leads: number;
}

/** What the Ledger filters offer, with how many leads on Ledger have each. */
export interface ApiLedgerOptions {
  /** Sheet leads plus completed OTJ students. */
  total: number;
  /** Old-sheet leads. */
  sheet?: number;
  /** Students of completed OTJ batches. */
  otj_completed?: number;
  enrolled: number;
  highlight: ApiLedgerOption[];
  call_status: ApiLedgerOption[];
  course: ApiLedgerOption[];
  years: number[];
}

export interface LedgerParams {
  page?: number;
  page_size?: number;
  search?: string;
  sheet_enrolled?: boolean;
  sheet_highlight?: string;
  sheet_call_status?: string;
  sheet_course?: string;
  ledger_year?: number;
  /** One kind only: old-sheet leads, or completed OTJ students. */
  ledger_source?: "sheet" | "otj";
}

/** A student in a batch with no Teams licence, for the Add form. */
export interface ApiTeamsStudentOption {
  enrollment: number;
  name: string;
  email: string;
  course_name: string;
  batch_name: string | null;
  is_coding: boolean;
}

/**
 * POST /api/leads/transfer/ — move leads or students to another workspace.
 * Send `leads`, `students` (student ids; each means its lead) or both, at most 200 together.
 */
export interface ApiTransferBody {
  leads?: number[];
  students?: number[];
  /** Workspace slug. */
  workspace: string;
  /** Left out: each lead keeps its counselor when they can open the workspace. null: none. */
  counselor?: number | null;
  note?: string;
  dry_run?: boolean;
}

/** One lead in the dry run: whether it can move, and what to know first. */
export interface ApiTransferPreviewLead {
  id: number;
  name: string;
  reference_number: string;
  /** Why it stays; null when it can move. */
  reason: string | null;
  counselor: { id: number; name: string } | null;
  /** False when the counselor can't open the other workspace. */
  counselor_stays: boolean;
  /** A lead with the same phone already in the other workspace. */
  same_phone: { id: number; name: string } | null;
  /** A converted lead, or one with a student record or an enrollment. */
  is_student?: boolean;
  /** For a student: what stays in this workspace (null for a lead). */
  stays_behind?: ApiTransferStaysBehind | null;
}

/** Only the student moves; these stay in the old workspace, still linked. */
export interface ApiTransferStaysBehind {
  enrollments: number;
  payments: number;
  invoices: number;
  certificates: number;
  /** Pending dues follow-ups go along with the lead. */
  dues_followups_moving: number;
}

export interface ApiTransferPreview {
  workspace: { slug: string; name: string };
  leads: ApiTransferPreviewLead[];
}

export interface ApiTransferResult {
  workspace: { slug: string; name: string };
  moved: number[];
  skipped: { id: number; name: string; reason: string }[];
}
