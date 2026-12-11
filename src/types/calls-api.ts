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
  /** Whole days, YYYY-MM-DD. */
  date_from?: string;
  date_to?: string;
}

export interface CallsParams extends CallsFilters {
  page?: number;
  page_size?: number;
  ordering?: string;
}

export interface CallsDailyStats {
  date: string;
  calls: number;
  seconds: number;
}

export interface CallsUserStats {
  user_id: number | null;
  name: string;
  calls: number;
  seconds: number;
}

/** GET /api/calls/summary/ — analytics for the same filters. */
export interface CallsSummary {
  total_calls: number;
  inbound: number;
  outbound: number;
  total_seconds: number;
  total_formatted: string;
  avg_seconds: number;
  connected_calls: number;
  /** Percentage, 0-100. */
  connect_rate: number;
  by_day: CallsDailyStats[];
  by_user: CallsUserStats[];

  /** Existing fields retained for compatibility. */
  calls: number;
  leads: number;
  talk_seconds: number;
  average_seconds: number;
}