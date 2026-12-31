/** B2B workspace: one lead is one organization (college, company, bank…). */

/** A kind of organization (Settings › Sectors), e.g. College, Bank. */
export interface ApiSector {
  id: number;
  name: string;
  position: number;
  is_active: boolean;
  /** Organizations in this sector. */
  lead_count?: number;
}

/** A person at an organization. */
export interface ApiLeadContact {
  id: number;
  lead: number;
  name: string;
  designation: string;
  phone: string;
  email: string;
  /** Don't email: left out of bulk emails. */
  no_email: boolean;
  notes: string;
  position: number;
  created_at: string;
  created_by_name: string | null;
}

export type LeadContactInput = Pick<ApiLeadContact, "name" | "designation" | "phone" | "email" | "no_email" | "notes">;

/** GET /leads/stage-counts/: organizations per stage (status null: no stage). */
export interface ApiStageCount {
  status: number | null;
  count: number;
}

/* ------------------------------------------------------------ part 2 */

export type VisitKind = "meeting" | "workshop" | "training" | "mou" | "stall" | "other";
export type VisitMode = "physical" | "online" | "our_office";

export const VISIT_KINDS: { value: VisitKind; label: string }[] = [
  { value: "meeting", label: "Meeting" },
  { value: "workshop", label: "Workshop" },
  { value: "training", label: "Training" },
  { value: "mou", label: "MOU" },
  { value: "stall", label: "Stall" },
  { value: "other", label: "Other" },
];
export const VISIT_MODES: { value: VisitMode; label: string }[] = [
  { value: "physical", label: "Physical" },
  { value: "online", label: "Online" },
  { value: "our_office", label: "At our office" },
];

/** A visit to an organization (or a meeting with it). */
export interface ApiVisit {
  id: number;
  lead: number;
  lead_name: string;
  lead_sector_name: string | null;
  date: string;
  kind: VisitKind;
  mode: VisitMode;
  contact: number | null;
  contact_name: string | null;
  /** Who we met, when not a saved contact person. */
  met: string;
  notes: string;
  team: number[];
  team_names: string[];
  /** Who used their own vehicle. */
  riders: number[];
  rider_names: string[];
  /** The training this was a session of. */
  training: number | null;
  training_title: string | null;
  /** Expenses linked to the visit (riders' fuel…). */
  expense_total?: string;
  created_by_name: string | null;
  created_at: string;
}

export interface VisitInput {
  lead?: number;
  date: string;
  kind: VisitKind;
  mode: VisitMode;
  contact: number | null;
  met: string;
  notes: string;
  team: number[];
  riders: number[];
  training: number | null;
}

export interface ApiVisitSummary {
  total: number;
  by_kind: Record<VisitKind, number>;
  by_mode: Record<VisitMode, number>;
  by_team: { user: number; name: string; count: number }[];
  rides: { user: number; name: string; count: number }[];
}

export type TrainingVat = "none" | "included" | "excluded";
export type TrainingStatus = "proposed" | "confirmed" | "running" | "completed" | "cancelled";

export const TRAINING_VAT: { value: TrainingVat; label: string }[] = [
  { value: "excluded", label: "VAT added" },
  { value: "included", label: "VAT included" },
  { value: "none", label: "No VAT" },
];
export const TRAINING_STATUSES: { value: TrainingStatus; label: string; tone: string }[] = [
  { value: "proposed", label: "Proposed", tone: "bg-slate-500/10 text-slate-600" },
  { value: "confirmed", label: "Confirmed", tone: "bg-sky-500/10 text-sky-600" },
  { value: "running", label: "Running", tone: "bg-amber-500/10 text-amber-700" },
  { value: "completed", label: "Completed", tone: "bg-emerald-500/10 text-emerald-700" },
  { value: "cancelled", label: "Cancelled", tone: "bg-red-500/10 text-red-600" },
];

/** A training (or workshop) sold to an organization, with its money. Amounts are strings. */
export interface ApiTraining {
  id: number;
  lead: number;
  lead_name: string;
  title: string;
  hours: string | null;
  days: number | null;
  amount: string;
  vat: TrainingVat;
  tds_percent: string;
  status: TrainingStatus;
  start_date: string | null;
  end_date: string | null;
  contact: number | null;
  contact_name: string | null;
  owner: number | null;
  owner_name: string | null;
  notes: string;
  created_by_name: string | null;
  created_at: string;
  taxable: string;
  vat_amount: string;
  total: string;
  tds_expected: string;
  received: string;
  tds_deducted: string;
  settled: string;
  due: string;
  mentor_cost: string;
  mentor_paid: string;
  mentor_to_pay: string;
  /** The training's expenses (trip, food…), any status. */
  expenses?: string;
  expenses_to_pay?: string;
  /** Before VAT, less mentors and expenses. */
  margin: string;
  /** In-house mentors' hours × rate, inside mentor_cost. */
  in_house_estimate?: string;
  visits_count: number;
  payments_count: number;
  mentor_names: string[];
}

export interface TrainingInput {
  lead?: number;
  title: string;
  hours: string | null;
  days: number | null;
  amount: string;
  vat: TrainingVat;
  tds_percent: string;
  status: TrainingStatus;
  start_date: string | null;
  end_date: string | null;
  contact: number | null;
  owner: number | null;
  notes: string;
}

export interface ApiTrainingSummary {
  count: number;
  total: string;
  taxable: string;
  vat: string;
  received: string;
  tds_deducted: string;
  due: string;
  mentor_cost: string;
  mentor_paid: string;
  mentor_to_pay: string;
  in_house_estimate: string;
  expenses?: string;
  expenses_to_pay?: string;
  margin: string;
  by_status: Record<TrainingStatus, number>;
}

/** Money received for a training. */
export interface ApiTrainingPayment {
  id: number;
  date: string;
  amount: string;
  tds: string;
  account: number | null;
  account_name: string | null;
  reference: string;
  note: string;
  created_by_name: string | null;
  created_at: string;
}

export type TrainingPaymentInput = Pick<ApiTrainingPayment, "date" | "amount" | "tds" | "account" | "reference" | "note">;

/**
 * A mentor: outside (external, paid per session) or one of the team (internal /
 * in-house, whose sessions are only counted). Every workspace has its own.
 */
export interface ApiMentor {
  id: number;
  name: string;
  phone: string;
  email: string;
  courses: string;
  in_house: boolean;
  user: number | null;
  user_name: string | null;
  /** B2B only: in-house hours on trainings. */
  hourly_rate: string | null;
  /** Same as in_house, in words. */
  kind?: "external" | "internal";
  /** External: what a session is paid. Internal: blank uses the external average. */
  rate_per_session?: string | null;
  notes: string;
  is_active: boolean;
  created_at: string;
  /** B2B training costs only. */
  costs_count: number;
  paid_total: string;
  to_pay_total: string;
  /** Course batch payments (every workspace). */
  batch_payments_count?: number;
  batch_paid_total?: string;
  batch_to_pay_total?: string;
  batch_counted_total?: string;
}

export type MentorInput = Pick<
  ApiMentor,
  "name" | "phone" | "email" | "courses" | "in_house" | "user" | "hourly_rate" | "notes" | "is_active"
> & { rate_per_session?: string | null };

export type MentorCostStatus = "to_pay" | "paid";

/** What a mentor costs for a training: their fee, fuel, and for in-house mentors an estimate. */
export interface ApiMentorCost {
  id: number;
  training: number;
  training_title: string;
  lead: number;
  lead_name: string;
  mentor: number;
  mentor_name: string;
  topic: string;
  hours: string | null;
  in_house: boolean;
  amount: string | null;
  fuel: string;
  status: MentorCostStatus;
  paid_on: string | null;
  note: string;
  created_at: string;
  estimate: string;
  payable: string;
  cost: string;
}

export interface MentorCostInput {
  training?: number;
  mentor: number;
  topic: string;
  hours: string | null;
  in_house: boolean;
  amount: string | null;
  fuel: string;
  status: MentorCostStatus;
  paid_on: string | null;
  note: string;
}

export interface ApiMentorCostSummary {
  count: number;
  paid: string;
  to_pay: string;
  in_house_estimate: string;
  cost: string;
}

/* ---------------------------------------------------------------- expenses */

export type ExpenseCategory =
  | "sponsorship"
  | "travel"
  | "fuel"
  | "food"
  | "stay"
  | "software"
  | "marketing"
  | "other";

export const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: "sponsorship", label: "Sponsorship" },
  { value: "travel", label: "Travel" },
  { value: "fuel", label: "Fuel" },
  { value: "food", label: "Food" },
  { value: "stay", label: "Stay" },
  { value: "software", label: "Software" },
  { value: "marketing", label: "Marketing" },
  { value: "other", label: "Other" },
];

export type ExpenseStatus = "to_pay" | "paid";

/** Money spent: a sponsorship, a trip, fuel, CapCut IDs… On an organization, a training or a visit, or none. */
export interface ApiExpense {
  id: number;
  date: string;
  category: ExpenseCategory;
  category_label: string;
  title: string;
  amount: string;
  lead: number | null;
  lead_name: string | null;
  training: number | null;
  training_title: string | null;
  visit: number | null;
  visit_date: string | null;
  vendor: string;
  spent_by: number | null;
  spent_by_name: string | null;
  status: ExpenseStatus;
  paid_on: string | null;
  account: number | null;
  account_name: string | null;
  note: string;
  created_by_name: string | null;
  created_at: string;
}

export interface ExpenseInput {
  date: string;
  category: ExpenseCategory;
  title: string;
  amount: string;
  lead: number | null;
  training: number | null;
  visit: number | null;
  vendor: string;
  spent_by: number | null;
  status: ExpenseStatus;
  paid_on: string | null;
  account: number | null;
  note: string;
}

export interface ApiExpenseSummary {
  count: number;
  total: string;
  paid: string;
  to_pay: string;
  by_category: Record<ExpenseCategory, string>;
}

/** Money in and out for a period, and what is still owed (GET /money/summary/). */
export interface ApiMoneySummary {
  received: string;
  tds: string;
  mentor_paid: string;
  expenses_paid: string;
  net: string;
  expenses_by_category: Record<ExpenseCategory, string>;
  owed_to_us: string;
  mentors_to_pay: string;
  expenses_to_pay: string;
  trainings: { count: number; total: string; margin: string };
  months: { month: string; received: string; spent: string }[];
}
