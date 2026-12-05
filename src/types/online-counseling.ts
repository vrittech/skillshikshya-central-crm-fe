/**
 * Online counseling page: TidyCal bookings and booking types.
 * Backend: apps/lead/counseling_views.py. Times are ISO strings in UTC.
 */
export type CounselingView = "upcoming" | "past" | "cancelled";

/** live = going on now, done = ended. */
export type BookingStatus = "upcoming" | "live" | "done" | "cancelled";

export interface TidyCalAccount {
  name: string;
  email: string;
  /** https://tidycal.com/<vanity>, or "" */
  booking_page: string;
  picture: string;
}

export interface BookingType {
  id: number;
  title: string;
  duration_minutes: number | null;
  price: number | null;
  currency_code: string;
  url: string;
  private: boolean;
  disabled: boolean;
}

export interface BookingLead {
  id: number;
  reference_number: string;
  name: string;
}

/** A TidyCal team member who hosts bookings: a counselor. */
export interface BookingHost {
  id: number;
  name: string;
}

export interface Booking {
  id: number;
  status: BookingStatus;
  starts_at: string;
  ends_at: string;
  duration_minutes: number | null;
  /** The booker's time zone. */
  timezone: string;
  booking_type: BookingType | null;
  name: string;
  email: string;
  phone: string;
  meeting_url: string;
  questions: { question: string; answer: string }[];
  hosts: BookingHost[];
  cancelled_at: string | null;
  created_at: string | null;
  /** The CRM lead with this email or phone, when the user can see it. */
  lead: BookingLead | null;
}

export interface CounselingCounts {
  today: number;
  next_7_days: number;
  upcoming: number;
  no_lead: number;
  live: number;
  next: Booking | null;
}

/** A TidyCal team. With one picked on Settings › TidyCal, only its bookings show. */
export interface TidyCalTeam {
  id: number;
  name: string;
}

/** Everyone who hosts a booking, for the counselor filter. */
export interface Counselor extends BookingHost {
  upcoming: number;
}

export interface CounselingSummary {
  ready: boolean;
  /** With a team picked, booking_page is the team's page. */
  account: TidyCalAccount | null;
  team: TidyCalTeam | null;
  /** For the counselor picked with ?host=, else for everyone. */
  counts: CounselingCounts | null;
  /** Always every counselor, whoever is picked. */
  counselors?: Counselor[];
  /** When the CRM last read the bookings from TidyCal. */
  fetched_at?: string;
  /** TidyCal tells the CRM when a booking changes. */
  live_updates?: boolean;
}

export interface BookingsPage {
  results: Booking[];
  page: number;
  has_next: boolean;
}

export interface CalendarPage {
  results: Booking[];
}
