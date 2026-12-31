/**
 * What the Calls page is showing (filters, sort and page), kept in the
 * address bar so a reload or a shared link opens the same view.
 *   /calls?q=sita&dir=outbound&by=5&range=7d&sort=-duration_seconds&page=2
 * A value left at its default is left out of the address.
 */
import type { CallDirection, CallsFilters, CallsOrdering, CallsSummary } from "@/types/calls-api";

export type CallsRange = "all" | "today" | "7d" | "month" | "custom";

export interface CallsView {
  search: string;
  direction: CallDirection | "all";
  /** A lead status name, or "all". */
  outcome: string;
  /** Who logged the call: a user id, or "all". */
  by: string;
  /** A branch id, or "all" (only the super admin has the picker). */
  branch: string;
  range: CallsRange;
  /** With range "custom": YYYY-MM-DD, or "" for no limit on that side. */
  from: string;
  to: string;
  sort: CallsOrdering;
  page: number;
}

export const DEFAULT_VIEW: CallsView = {
  search: "",
  direction: "all",
  outcome: "all",
  by: "all",
  branch: "all",
  range: "all",
  from: "",
  to: "",
  sort: "-call_timestamp",
  page: 1,
};

export const RANGES: { value: CallsRange; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "month", label: "This month" },
  { value: "custom", label: "Custom" },
];

const DIRECTIONS: CallsView["direction"][] = ["all", "inbound", "outbound", "whatsapp"];
const SORTS: CallsOrdering[] = ["-call_timestamp", "call_timestamp", "-duration_seconds", "duration_seconds"];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^\d+$/;

function oneOf<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/** The view an address asks for. Anything it doesn't understand falls back to the default. */
export function readView(params: URLSearchParams): CallsView {
  const range = oneOf(params.get("range"), RANGES.map((r) => r.value), "all");
  const day = (key: string) => (range === "custom" && DAY.test(params.get(key) ?? "") ? (params.get(key) as string) : "");
  const id = (key: string) => (ID.test(params.get(key) ?? "") ? (params.get(key) as string) : "all");
  const page = Number(params.get("page"));
  return {
    search: params.get("q") ?? "",
    direction: oneOf(params.get("dir"), DIRECTIONS, "all"),
    outcome: params.get("outcome") || "all",
    by: id("by"),
    branch: id("branch"),
    range,
    from: day("from"),
    to: day("to"),
    sort: oneOf(params.get("sort"), SORTS, "-call_timestamp"),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** The address for a view: only what differs from the default. */
export function writeView(view: CallsView): URLSearchParams {
  const params = new URLSearchParams();
  const set = (key: string, value: string, unset: string) => {
    if (value !== unset) params.set(key, value);
  };
  set("q", view.search, "");
  set("dir", view.direction, "all");
  set("outcome", view.outcome, "all");
  set("by", view.by, "all");
  set("branch", view.branch, "all");
  set("range", view.range, "all");
  if (view.range === "custom") {
    set("from", view.from, "");
    set("to", view.to, "");
  }
  set("sort", view.sort, "-call_timestamp");
  set("page", String(view.page), "1");
  return params;
}

/** True when anything narrows the list (the sort and the page don't). */
export function isFiltered(view: CallsView): boolean {
  return (
    view.search.trim() !== "" ||
    view.direction !== "all" ||
    view.outcome !== "all" ||
    view.by !== "all" ||
    view.branch !== "all" ||
    view.range !== "all"
  );
}

/** "2026-10-28" moved by whole days. */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The first and last Nepal day a view covers ("" = no limit). `today` is today in Nepal. */
export function daysOf(view: Pick<CallsView, "range" | "from" | "to">, today: string): { from: string; to: string } {
  switch (view.range) {
    case "today":
      return { from: today, to: today };
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "month":
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case "custom":
      return { from: view.from, to: view.to };
    default:
      return { from: "", to: "" };
  }
}

/** What the API is asked for. The server cuts the days at Nepal midnight, so "to" takes in its whole day. */
export function filtersOf(view: CallsView, today: string): CallsFilters {
  const { from, to } = daysOf(view, today);
  return {
    search: view.search.trim() || undefined,
    direction: view.direction === "all" ? undefined : view.direction,
    outcome: view.outcome === "all" ? undefined : view.outcome,
    created_by: view.by === "all" ? undefined : Number(view.by),
    branch_id: view.branch === "all" ? undefined : Number(view.branch),
    date_from: from || undefined,
    date_to: to || undefined,
  };
}

/** A click on a column heading: longest or newest first, then the other way round. */
export function nextSort(current: CallsOrdering, column: "call_timestamp" | "duration_seconds"): CallsOrdering {
  return current === `-${column}` ? column : `-${column}`;
}

/**
 * The `ordering` the API is sent. Many calls share a duration (0 above all), so
 * the newest of them go first: without that, rows could swap pages between requests.
 */
export function orderingOf(sort: CallsOrdering): string {
  return sort.endsWith("duration_seconds") ? `${sort},-call_timestamp` : sort;
}

/** Past this many days the chart draws a column a month, not a day. */
const MOST_DAILY_COLUMNS = 92;

/**
 * The summary's days as chart columns, oldest first, with the days that had no
 * calls filled in as 0. Covers the picked days, else from the first to the
 * last day with calls. A long stretch is added up by month ("2026-10").
 */
export function chartColumns(
  byDay: CallsSummary["by_day"],
  from: string,
  to: string,
): { date: string; value: number }[] {
  if (byDay.length === 0 && !(from && to)) return [];
  const calls = new Map(byDay.map((d) => [d.date, d.calls]));
  const first = from || byDay[0].date;
  const end = to || byDay[byDay.length - 1].date;
  const days: string[] = [];
  for (let day = first; day <= end && days.length < 3700; day = addDays(day, 1)) days.push(day);
  if (days.length <= MOST_DAILY_COLUMNS) return days.map((date) => ({ date, value: calls.get(date) ?? 0 }));
  const months = new Map<string, number>();
  for (const day of days) months.set(day.slice(0, 7), (months.get(day.slice(0, 7)) ?? 0) + (calls.get(day) ?? 0));
  return [...months].map(([date, value]) => ({ date, value }));
}

/** 20 a page, page 2 of 128 → "Showing 21–40 of 128". */
export function showingText(page: number, pageSize: number, count: number): string {
  if (count === 0) return "No calls";
  const start = (page - 1) * pageSize + 1;
  return `Showing ${start}–${Math.min(page * pageSize, count)} of ${count}`;
}
