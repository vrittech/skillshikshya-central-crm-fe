import type { ApiCallRecording } from "@/types/leads-api";

export type CallDirection = "inbound" | "outbound" | "whatsapp";

/** One call from the calls log (GET /api/calls/). */
export interface ApiCall {
  id: number;
  lead: number;
  lead_name: string;
  lead_reference_number: string | null;
  call_timestamp: string;
  direction: CallDirection;
  /** As saved: the Log call form saves the user's id here. Show `caller_name`. */
  caller: string;
  caller_name: string;
  phone_number: string;
  duration_seconds: number;
  /** "MM:SS", e.g. "04:19". */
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

/** The columns the list sorts by; a leading "-" is newest or longest first. */
export type CallsOrdering = "call_timestamp" | "-call_timestamp" | "duration_seconds" | "-duration_seconds";

/** What the list, the summary and the export are all narrowed by. */
export interface CallsFilters {
  search?: string;
  direction?: CallDirection;
  outcome?: string;
  /** Who logged the call (user id). */
  created_by?: number;
  /** Whole Nepal days, YYYY-MM-DD, both included. */
  date_from?: string;
  date_to?: string;
  /** The super admin only: one branch. */
  branch_id?: number;
}

export interface CallsParams extends CallsFilters {
  /** One or more columns, comma separated (lib/calls-view.ts orderingOf). */
  ordering?: string;
  page?: number;
  page_size?: number;
}

/** GET /api/calls/summary/ — figures for the same filters. */
export interface CallsSummary {
  total_calls: number;
  inbound: number;
  outbound: number;
  whatsapp: number;
  total_seconds: number;
  /** "HH:MM:SS". */
  total_formatted: string;
  avg_seconds: number;
  /** Calls that lasted more than 0 seconds. */
  connected_calls: number;
  /** connected_calls / total_calls, 0 to 1. */
  connect_rate: number;
  /** Different leads called. */
  leads: number;
  /** Nepal days that have calls, oldest first. */
  by_day: { date: string; calls: number; seconds: number }[];
  /** The 10 users who logged the most calls. user_id is null for "Unknown". */
  by_user: { user_id: number | null; name: string; calls: number; seconds: number }[];
}

/** GET /api/calls/branches/ — empty unless the user may look across branches. */
export interface CallBranch {
  id: number;
  name: string;
}
