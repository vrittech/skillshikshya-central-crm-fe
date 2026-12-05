/**
 * Agents report: who holds how many leads, who sold whom, and what came of
 * it (GET /reports/agents/ and /reports/agents/{id|none}/).
 *
 * The agent of a sale is the user the enrollment is credited to (sold_by).
 * Money figures are strings, or null for users without the payment right.
 */
import type { ReportBaseParams } from "@/types/reports-api";

export type Money = string | null;

export interface AgentInfo {
  id: number;
  name: string;
  email: string;
  designation: string | null;
  phone: string | null;
  is_active: boolean;
  is_staff: boolean;
}

export interface AgentFigures {
  /** Leads assigned to the agent now. */
  leads: number;
  open_leads: number;
  converted_leads: number;
  /** Leads made in the period that the agent holds now. */
  new_leads: number;
  overdue_followups: number;
  conversion_rate: number;
  /** Enrollments confirmed in the period. */
  sales: number;
  sales_value: Money;
  students: number;
  average_sale: Money;
  /** Sales in the period now cancelled or dropped out. */
  lost: number;
  lost_value: Money;
  /** Pending enrollments now. */
  pending: number;
  pending_value: Money;
  payments: number;
  collected: Money;
  refunds: number;
  refunded: Money;
  refunded_students: number;
  net_collected: Money;
  /** Owed now on the agent's confirmed, active and completed sales. */
  owed: Money;
  owing_students: number;
  /** Monthly sales target, when the period is one whole month. */
  target: Money;
  target_progress: number | null;
}

export interface AgentRow extends AgentFigures {
  /** null = sales and leads with no agent. */
  agent: AgentInfo | null;
}

export interface AgentTrendPoint {
  /** YYYY-MM-DD (by day) or YYYY-MM (by month). */
  period: string;
  sales: number;
  sales_value: Money;
  collected: Money;
  refunds: number;
  refunded: Money;
}

export interface AgentTrend {
  by: "day" | "month";
  results: AgentTrendPoint[];
}

export interface AgentSalesReport {
  date_range: { start_date: string | null; end_date: string | null };
  totals: AgentFigures;
  results: AgentRow[];
  trend: AgentTrend;
}

export interface AgentSale {
  enrollment: number;
  lead: number;
  name: string;
  student_id: string | null;
  phone: string | null;
  course_name: string;
  batch_name: string | null;
  status: string;
  status_label: string;
  enrollment_date: string | null;
  confirmed_at: string | null;
  agreed: Money;
  paid: Money;
  refunded: Money;
  owed: Money;
  /** Who holds the lead now, when it is not the agent. */
  counselor_name: string | null;
}

export interface AgentRefund {
  id: number;
  created_at: string;
  amount: Money;
  reason: string;
  recorded_by_name: string | null;
  enrollment: number;
  lead: number;
  name: string;
  course_name: string;
}

export interface AgentLeadStatus {
  status: number | null;
  name: string;
  color: string | null;
  count: number;
}

export interface AgentChange {
  id: number;
  created_at: string;
  enrollment: number;
  lead: number;
  name: string;
  course_name: string;
  from_name: string | null;
  to_name: string | null;
  /** True when the sale came to this agent, false when it went away. */
  gained: boolean;
  reason: string;
  by_name: string;
}

export interface AgentDetailReport {
  date_range: { start_date: string | null; end_date: string | null };
  agent: AgentInfo | null;
  monthly_target: Money;
  figures: AgentFigures;
  sales: AgentSale[];
  pending: AgentSale[];
  refunds: AgentRefund[];
  leads_by_status: AgentLeadStatus[];
  agent_changes: AgentChange[];
  trend: AgentTrend;
}

export type AgentReportParams = ReportBaseParams;
