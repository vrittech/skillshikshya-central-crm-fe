import type { ApiCallRecording } from "@/types/leads-api";

/** One call from the calls log (GET /api/calls/). */
export interface ApiCall {
  id: number;
  lead: number;
  lead_name: string;
  lead_reference_number: string | null;
  call_timestamp: string;
  direction: "inbound" | "outbound" | "whatsapp";
  caller: string;
  phone_number: string;
  duration_seconds: number;
  /** Read-only MM:SS string from the backend. */
  duration_formatted?: string;
  outcome: string | null;
  notes: string | null;
  recording_url: string | null;
  recording?: ApiCallRecording | null;
  next_followup_at: string | null;
  next_action: string | null;
  created_by: number | null;
  created_by_name: string | null;
  created_at: string;
}

export interface CallsFilters {
  search?: string;
  direction?: "inbound" | "outbound" | "whatsapp";
  outcome?: string;
  /** Who logged the call (user id). */
  created_by?: number;
  /** Staff branch filter. */
  branch_id?: number;
  /** Whole days in Nepal time, YYYY-MM-DD. */
  date_from?: string;
  date_to?: string;
  /** ISO date/time with offset, sent as the start/end of a Nepal day. */
  call_timestamp__gte?: string;
  call_timestamp__lte?: string;
}

export interface CallsParams extends CallsFilters {
  page?: number;
  page_size?: number;
  ordering?: string;
}

export interface CallBranch {
  id: number;
  name: string;
}

/** GET /api/calls/summary/ — totals for the same filters. */
export interface CallsSummaryDay {
  date: string | null;
  calls: number;
  seconds: number;
}

export interface CallsSummaryUser {
  user_id: number | null;
  name: string;
  calls: number;
  seconds: number;
}

export interface CallsSummary {
  total_calls: number;
  inbound: number;
  outbound: number;
  total_seconds: number;
  total_formatted: string;
  avg_seconds: number;
  connected_calls: number;
  connect_rate: number;
  by_day: CallsSummaryDay[];
  by_user: CallsSummaryUser[];
}
