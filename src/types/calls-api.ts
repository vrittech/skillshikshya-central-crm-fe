import type { ApiCallRecording } from "@/types/leads-api";

export type CallDirection = "inbound" | "outbound" | "whatsapp";

export type CallSortKey = "call_timestamp" | "duration_seconds";
/** "-" is newest or longest first. */
export type CallOrdering = CallSortKey | `-${CallSortKey}`;

/** One call from the calls log (GET /api/calls/). */
export interface ApiCall {
  id: number;
  lead: number;
  lead_name: string;
  lead_reference_number: string | null;
  call_timestamp: string;
  direction: CallDirection;
  caller: string;
  phone_number: string;
  duration_seconds: number;
  /** MM:SS. */
  duration_formatted: string;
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
  direction?: CallDirection;
  outcome?: string;
  /** Who logged the call (user id). */
  created_by?: number;
  /** Whole days, YYYY-MM-DD. */
  date_from?: string;
  date_to?: string;
}

/** The filters and order: what the export takes. */
export interface CallsListParams extends CallsFilters {
  ordering?: CallOrdering;
}

export interface CallsParams extends CallsListParams {
  page?: number;
  page_size?: number;
}

/** GET /api/calls/summary/ — totals for the same filters. */
export interface CallsSummary {
  total_calls: number;
  inbound: number;
  outbound: number;
  whatsapp: number;
  /** Different leads called. */
  leads: number;
  total_seconds: number;
  avg_seconds: number;
  /** Calls longer than 0 seconds. */
  connected_calls: number;
  /** Their share of all calls, 0 to 1. */
  connect_rate: number;
  /** Oldest first; days with no calls are left out. */
  by_day: CallsByDay[];
  /** The ten who logged the most calls. */
  by_user: CallsByUser[];
}

export interface CallsByDay {
  /** Nepal day, YYYY-MM-DD. */
  date: string;
  calls: number;
  seconds: number;
}

export interface CallsByUser {
  /** null for calls whose user was deleted. */
  user_id: number | null;
  name: string;
  calls: number;
  seconds: number;
}
