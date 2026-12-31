import type { BatchMentorTotals, MentorPayment } from "./mentor-payments";

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** A separate set of leads, settings and call minutes (B2C, Master class). */
export interface Workspace {
  id: number;
  slug: string;
  name: string;
  is_default: boolean;
}

/** What a workspace holds; only the kinds it has any of. */
export type WorkspaceCounts = Partial<
  Record<"leads" | "courses" | "batches" | "students" | "teams_licences" | "call_minutes", number>
>;

/** A workspace on Settings › Workspaces (admins only). */
export interface ManagedWorkspace extends Workspace {
  position: number;
  counts: WorkspaceCounts;
  /** People who can open it. */
  users_count: number;
  /** Why it can't be deleted; blank when it can. */
  blocked_reason: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  /** Group (role) IDs — M2M. Present in login/register responses, not the list serializer. */
  groups?: number[];
  /** Effective permission codenames, e.g. "account.add_user". Login/register only. */
  user_permissions?: string[];
  daily_call_target_min: number | null;
  monthly_enrollment_target: string | null;
  designation: string | null;
  phone: string | null;
  shift_start: string | null;
  shift_end: string | null;
  custom_weekly_offs: boolean;
  work_sun: boolean;
  work_mon: boolean;
  work_tue: boolean;
  work_wed: boolean;
  work_thu: boolean;
  work_fri: boolean;
  work_sat: boolean;
  exclude_from_calls: boolean;
  exclude_from_enrollment: boolean;
  is_active: boolean;
  /** The one super admin: every right, every workspace. */
  is_super_admin?: boolean;
  /** Still sent, but mean nothing for rights: use is_super_admin and user_permissions. */
  is_staff: boolean;
  is_superuser: boolean;
  /** False until someone added in the app opens their invite and sets a password. */
  email_verified?: boolean;
  last_login: string | null;
  /** Call minutes left in the open workspace, in seconds (read-only; admins add minutes, calls use them). */
  call_seconds_balance?: number;
  /** Ids of the workspaces this user may open (staff open every one). */
  workspaces?: number[];
  /** The workspaces the signed-in user may open (from /users/me/ and login). */
  open_workspaces?: Workspace[];
}

/** A new user gets an email invite and sets their own password. */
export interface RegisterPayload {
  name: string;
  email: string;
  phone?: string;
  designation?: string;
  daily_call_target_min?: number;
  monthly_enrollment_target?: string;
  shift_start?: string;
  shift_end?: string;
  custom_weekly_offs?: boolean;
  work_sun?: boolean;
  work_mon?: boolean;
  work_tue?: boolean;
  work_wed?: boolean;
  work_thu?: boolean;
  work_fri?: boolean;
  work_sat?: boolean;
  exclude_from_calls?: boolean;
  exclude_from_enrollment?: boolean;
  groups?: number[];
  workspaces?: number[];
}

/** A change to a user's sign-in email, approved by an administrator. */
export interface EmailChange {
  id: number;
  user: number;
  user_name: string;
  old_email: string;
  new_email: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  requested_by: number | null;
  requested_by_name: string | null;
  decided_by: number | null;
  decided_by_name: string | null;
  decided_at: string | null;
  reject_reason: string;
  created_at: string;
}

export type UpdateUserPayload = Partial<
  Omit<User, "id" | "is_staff" | "is_superuser" | "is_super_admin" | "last_login">
>;

export interface Group {
  id: number;
  name: string;
  permissions: number[];
}

export interface ApiNotification {
  id: number;
  /** "followup_missed" plays a sound when it arrives. */
  kind?: "" | "followup_reminder" | "followup_missed";
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export interface Permission {
  id: number;
  name: string;
  codename: string;
  content_type: number;
  content_type_name: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ChangePasswordPayload {
  old_password: string;
  new_password: string;
  confirm_new_password: string;
}

export interface ResetPasswordPayload {
  uid: string;
  token: string;
  new_password: string;
  confirm_new_password: string;
}

export interface UserListParams {
  page?: number;
  page_size?: number;
  search?: string;
  name?: string;
  email?: string;
  designation?: string;
  phone?: string;
  is_active?: boolean;
  group?: number;
  /** Comma-separated role ids: users in any of them. */
  group__in?: string;
  /** Only people who can open the current workspace (pickers). */
  in_workspace?: boolean;
  /** Only people who can open this workspace (slug), e.g. moving leads there. */
  can_open?: string;
  ordering?: string;
}

export type CourseType = "course" | "master_class" | "job_ready_program";

/** `/api/course-categories/` — see course_app_apis_guide.md §Course Categories. */
export interface CourseCategory {
  id: number;
  name: string;
  description: string | null;
  is_active: boolean;
}

export type CourseCategoryPayload = Partial<Omit<CourseCategory, "id">>;

export interface Course {
  id: number;
  course_type: CourseType;
  name: string;
  full_amount: string;
  /** The JRP (Job Ready Program) price; null = the course takes no JRP students. */
  jrp_amount?: string | null;
  one_time_payment_discount: string | null;
  syllabus: string | null;
  remarks: string | null;
  /** The sentence on its completion certificates; **text** is bold. */
  certificate_text?: string;
  /** Coding courses' Teams email adds the VS Code install guide. */
  is_coding?: boolean;
  /** Attached category IDs (write) — see course_app_apis_guide.md §Course Categories. */
  categories?: number[];
  /** Read-only display names returned by the API. */
  category_names?: string[];
}

export type CoursePayload = Partial<Omit<Course, "id">>;

export interface CourseListParams {
  page?: number;
  page_size?: number;
  search?: string;
  name?: string;
  course_type?: CourseType;
  ordering?: string;
}

/* ------------------------------------------------------------------ batches */

/**
 * A shift (Morning / Day / Evening) — `/api/batches/`.
 * Not a cohort: a cohort is a `CourseBatch`, which points at one of these.
 */
export interface Batch {
  id: number;
  name: string;
  /** Older slots kept the time as text here; new ones use start_time and end_time. */
  description: string | null;
  /** "06:00" — a time of day; the end is after the start, same day. */
  start_time: string | null;
  end_time: string | null;
  duration_minutes: number | null;
  is_active: boolean;
  created_by: number | null;
  created_at?: string;
  updated_at?: string;
}

export type BatchPayload = Partial<
  Pick<Batch, "name" | "description" | "start_time" | "end_time" | "is_active">
>;

export interface BatchListParams {
  page?: number;
  page_size?: number;
  search?: string;
  name?: string;
  is_active?: boolean;
  ordering?: string;
}

/** A specific run of a course — named cohort + shift + dates. */
/** Upcoming and running batches take students; a closed one takes no one new. */
export type CourseBatchStatus = "upcoming" | "running" | "closed";
export type CourseBatchMode = "physical" | "online";

export interface CourseBatch {
  id: number;
  name: string;
  /** Who chases this batch's dues; set with POST …/dues-owner/ (read-only on PATCH). */
  dues_owner?: number | null;
  dues_owner_name?: string | null;
  /** Auto-generated on the backend, e.g. `PY-2026-001`. Read-only. */
  coursebatch_id: string;
  /** The number the team gives the batch (unique within its course). */
  batch_number?: string;
  /** The batch number, else coursebatch_id: what the batch is called by. */
  code?: string;
  course: number;
  course_name?: string;
  batch: number | null;
  batch_name?: string | null;
  /** The shift's times, "HH:MM" (read-only). */
  batch_start_time?: string | null;
  batch_end_time?: string | null;
  start_date: string | null;
  end_date: string | null;
  /** Number of seats. Required; null only on older batches made before that, which take no one. */
  capacity: number | null;
  mode: CourseBatchMode;
  /** The learning mode (Settings › Learning modes). */
  learning_mode?: number | null;
  /** The learning mode's name; the old Physical/Online for a batch without one. */
  mode_display?: string;
  status: CourseBatchStatus;
  status_display?: string;
  trainer: string | null;
  /** Students sitting in the batch now (read-only). */
  seats_taken?: number;
  /** capacity - seats_taken, never below 0. null when no seats are set. */
  seats_left?: number | null;
  /** Pending enrollments that chose this batch; they take a seat on confirm. */
  waiting_count?: number;
  is_active: boolean;
  created_by: number | null;
  created_by_name?: string | null;
  created_at?: string;
  updated_at?: string;
  /** The batch's shifts (time slots), each with its students. The first is `batch`. */
  shifts?: CourseBatchShift[];
}

/** One shift of a batch. `shift` is the shift (time slot) id; `id` is this batch's row. */
export interface CourseBatchShift {
  id: number;
  shift: number;
  name: string;
  start_time: string | null;
  end_time: string | null;
  completed_at: string | null;
  completed_by_name: string | null;
  /** Students sitting in this shift now. */
  students: number;
  /** Of those, the ones still studying: completing the shift completes them. */
  studying: number;
}

/** One row of GET /course-batches/{id}/students/. */
export interface BatchStudentRow {
  enrollment: number;
  lead: number;
  name: string;
  phone: string | null;
  student_id: string | null;
  status: string;
  /** Day they joined, moved in, resumed — or paused, on a paused row. */
  since: string | null;
  how: "join" | "move" | "resume" | "pause" | null;
  how_display: string;
  from_batch: number | null;
  from_batch_name: string | null;
  /** The batch their fees count on. */
  money_batch: number | null;
  money_batch_name: string | null;
  /** True when the money batch is another batch: this batch's revenue leaves them out. */
  moved_in: boolean;
  /** The batch shift (CourseBatchShift id) they sit in, on seated rows. */
  shift?: number | null;
  shift_name?: string | null;
  /** Moved-out rows only: the batch they moved to, and where they are now. */
  to_batch?: number | null;
  to_batch_name?: string | null;
  seat_state?: "seated" | "paused" | "none";
  now_batch?: number | null;
  now_batch_name?: string | null;
  /** Normal, JRP or OTJ. */
  join_type?: JoinType;
  /** The batch page table the row belongs in: a repeat seat is "repeat" whatever its join type. */
  section?: BatchSection;
  is_repeat?: boolean;
  repeat_of?: number | null;
  /** A free repeat seat of someone who enrolled before the CRM: no home batch, no money. */
  ledger_repeat?: boolean;
  /** The enrollment that holds the fee: the row's own, or a repeat seat's first enrollment. */
  home_enrollment?: number;
  home_batch?: number | null;
  home_batch_name?: string | null;
  /** The money of the home enrollment. */
  money?: EnrollmentMoney;
  /** The course a credit (money.credit) was paid on, from Change course. */
  credit_from_course?: string | null;
}

/** Normal, JRP (pays the course's JRP price) or OTJ (a partner pays). */
export type JoinType = "normal" | "jrp" | "otj";

/** The tables of the batch page. */
export type BatchSection = "students" | "jrp" | "otj" | "repeat" | "refund";

/** What an enrollment charges and has: fee charged, real payments, credit from an earlier course, due. */
export interface EnrollmentMoney {
  fee: string;
  paid: string;
  credit: string;
  due: string;
}

/** A student who left this batch through Change course: their payments stay counted here. */
export interface BatchChangedCourseRow {
  enrollment: number;
  lead: number;
  name: string;
  phone: string | null;
  student_id: string | null;
  join_type: JoinType;
  money: EnrollmentMoney;
  to_enrollment: number;
  to_course: string;
  to_batch: number | null;
  to_batch_name: string | null;
  changed_on: string | null;
}

/** A JRP lead who picked this batch at Add student and hasn't enrolled in its course yet. */
export interface BatchJrpWaitingRow {
  lead: number;
  name: string;
  phone: string | null;
  counselor: number | null;
  counselor_name: string | null;
  added_at: string;
}

export interface BatchStudents {
  /** The order to show the seated rows' sections in. */
  sections?: BatchSection[];
  seated: BatchStudentRow[];
  /** Shown under JRP students as "Not enrolled yet"; not counted in the seats. */
  jrp_waiting?: BatchJrpWaitingRow[];
  paused: BatchStudentRow[];
  /** Students who moved from this batch to another one. */
  moved_out?: BatchStudentRow[];
  /** Students who left this batch through Change course. */
  changed_course?: BatchChangedCourseRow[];
}

/** A batch's money, counted on the batch the student first joined. Money is a string. */
export interface BatchFigures {
  students: number;
  fees: string;
  collected: string;
  owed: string;
  costs: string;
  /** collected - costs */
  profit: string;
}

export type BatchCostKind = "trainer" | "venue" | "licences" | "other";

export interface BatchCost {
  id: number;
  course_batch: number;
  kind: BatchCostKind;
  kind_display: string;
  amount: string;
  spent_on: string;
  note: string;
  created_by: number;
  created_by_name: string;
  created_at: string;
  voided_at: string | null;
  voided_by: number | null;
  voided_by_name: string | null;
  void_reason: string | null;
}

export interface BatchCostPayload {
  kind: BatchCostKind;
  amount: string;
  spent_on?: string;
  note?: string;
}

/** A close or reopen of a batch. A close row keeps the figures of that day. */
export interface BatchClosing {
  id: number;
  kind: "close" | "reopen";
  kind_display: string;
  reason: string;
  students: number | null;
  fees: string | null;
  collected: string | null;
  owed: string | null;
  costs: string | null;
  profit: string | null;
  /** Close rows: what the close checklist still had open. */
  checklist?: BatchClosingChecklist | null;
  created_by: number;
  created_by_name: string;
  created_at: string;
}

export interface BatchClosingChecklist {
  ready: boolean;
  closed_anyway: boolean;
  pending: string[];
  teams: string[];
  owing_count: number;
  owing_total: string;
  /** Students the close marked completed, with their status before it. */
  completed?: { enrollment: number; before: string }[];
}

interface BatchCheckPerson {
  enrollment: number;
  lead: number;
  name: string;
  student_id: string | null;
}

/** GET /course-batches/{id}/close-check/ */
export interface BatchCloseCheck {
  batch: number;
  status: CourseBatchStatus;
  ready: boolean;
  /** Sitting in the batch (confirmed, active): closing marks them completed. */
  completing: (BatchCheckPerson & { status: string; status_display: string })[];
  /** Still pending for the batch: open until cancelled or moved. */
  pending: (BatchCheckPerson & { status: string; status_display: string })[];
  teams: (BatchCheckPerson & {
    licence: number;
    account: string;
    state: string;
    state_display: string;
    reason: string;
  })[];
  /** Null without the payment right. */
  owing: { count: number; total: string; people: (BatchCheckPerson & { owed: string })[] } | null;
}

/** GET /course-batches/by-course/: every course with its batches counted. */
export interface CourseBatchSummary {
  id: number;
  name: string;
  course_type: CourseType;
  full_amount: string;
  category_names: string[];
  batches: number;
  running: number;
  upcoming: number;
  closed: number;
  /** Students sitting in its batches now. */
  students: number;
  next_start: string | null;
  last_start: string | null;
}

/** One paid-status bucket of the batch sheet (apps/course/sheet.py). */
export type SheetPaidStatus = "full" | "above_half" | "half" | "below_half" | "unpaid";

/** A student's row on the batch sheet. Money fields come only with the payment right. */
export interface BatchSheetRow {
  enrollment: number;
  lead: number;
  student: number | null;
  student_id: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  /** Office, Online or Hybrid, or empty. */
  mode: string;
  status: string;
  paused: boolean;
  shift_name: string | null;
  how: string;
  from_batch_name: string | null;
  money_batch_name: string | null;
  /** The newest call note, when it was and who wrote it. */
  note: string;
  note_at: string | null;
  note_by: string;
  listed_fee?: string;
  standard_discount?: string;
  additional_discount?: string;
  to_pay?: string;
  paid?: string;
  left?: string;
  paid_status?: SheetPaidStatus;
  paid_status_display?: string;
}

/** GET /course-batches/{id}/delete-check/: what deleting the batch removes. */
export interface BatchDeleteCheck {
  batch: number;
  name: string;
  enrollments: number;
  /** Students deleted with the batch: they have no other enrollment. */
  students: number;
  /** Students who also take another course: they stay, with that course. */
  students_kept: number;
  payments: number;
  invoices: number;
  money_entries: number;
  certificates: number;
  /** Seat history rows (joins, moves, pauses). */
  placements: number;
  costs: number;
  /** Students whose fees are on another batch: they stay, only their seat here goes. */
  moved_through_kept: number;
  /** Mentor payments of the batch: deleted with it. */
  mentor_payments?: number;
}

/** GET /course-batches/{id}/sheet/ */
export interface BatchSheet {
  batch: number;
  sees_money: boolean;
  paid_statuses: { value: SheetPaidStatus; label: string }[];
  totals: { count: number; paid?: string; left?: string; by_status?: Record<SheetPaidStatus, number> };
  /** This batch's own students. */
  students: BatchSheetRow[];
  /** Students whose fees are on another batch (moved in or repeating). */
  repeat: BatchSheetRow[];
  paused: BatchSheetRow[];
}

/** GET /course-batches/{id}/money/ */
/** Without the batch cost right a close or reopen reply has only batch and status. */
export interface BatchMoney {
  batch: number;
  status: CourseBatchStatus;
  figures: BatchFigures;
  /** Closed batches only: the figures kept at close, and what came after. */
  at_close: BatchFigures | null;
  after_close: BatchFigures | null;
  closed_at: string | null;
  costs: BatchCost[];
  closings: BatchClosing[];
  /** figures.costs = the batch's own costs + its mentor payments. */
  cost_split?: { batch_costs: string; mentor_payments: string };
  mentor_totals?: BatchMentorTotals;
  mentor_payments?: MentorPayment[];
}

export type CourseBatchPayload = Partial<
  Pick<
    CourseBatch,
    | "name"
    | "batch_number"
    | "course"
    | "start_date"
    | "end_date"
    | "capacity"
    | "learning_mode"
    | "status"
    | "trainer"
    | "is_active"
  >
> &
  Required<Pick<CourseBatch, "batch">> & {
    /** Shift (time slot) ids, in order; the first is `batch`. */
    shift_ids?: number[];
  };

export interface CourseBatchListParams {
  page?: number;
  page_size?: number;
  search?: string;
  name?: string;
  coursebatch_id?: string;
  course?: number;
  batch?: number;
  start_date?: string;
  end_date?: string;
  is_active?: boolean;
  /** One status, or several (sent as repeated `status=` params). */
  status?: CourseBatchStatus | CourseBatchStatus[];
  mode?: CourseBatchMode;
  ordering?: string;
}
