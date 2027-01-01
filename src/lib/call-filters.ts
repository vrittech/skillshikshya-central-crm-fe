import { addDays } from "@/lib/tasks";
import type { CallDirection, CallOrdering, CallsFilters } from "@/types/calls-api";

/** What the calls list shows. "" = any. Kept in the URL, so a link opens the same view. */
export interface CallView {
  search: string;
  direction: CallDirection | "";
  outcome: string;
  /** Who logged the call (user id). */
  by: string;
  /** Whole Nepal days, YYYY-MM-DD. */
  from: string;
  to: string;
  sort: CallOrdering;
  page: number;
}

const DIRECTIONS: readonly string[] = ["inbound", "outbound", "whatsapp"] satisfies CallDirection[];
const SORTS: readonly string[] = [
  "call_timestamp",
  "-call_timestamp",
  "duration_seconds",
  "-duration_seconds",
] satisfies CallOrdering[];
const DEFAULT_SORT: CallOrdering = "-call_timestamp";

const isDirection = (v: string): v is CallDirection => DIRECTIONS.includes(v);
const isSort = (v: string): v is CallOrdering => SORTS.includes(v);
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const isPositive = (v: string) => /^[1-9]\d*$/.test(v);

/* ------------------------------------------------- the URL query */

/** Reads the view from the URL. A value the list can't use counts as not set. */
export function viewFromQuery(q: URLSearchParams): CallView {
  const get = (param: string) => q.get(param) ?? "";
  const direction = get("direction");
  const sort = get("sort");
  return {
    search: get("search"),
    direction: isDirection(direction) ? direction : "",
    outcome: get("outcome"),
    by: isPositive(get("by")) ? get("by") : "",
    from: isDay(get("from")) ? get("from") : "",
    to: isDay(get("to")) ? get("to") : "",
    sort: isSort(sort) ? sort : DEFAULT_SORT,
    page: isPositive(get("page")) ? Number(get("page")) : 1,
  };
}

/** The URL for a view: only what differs from the plain list, to keep links short. */
export function viewToQuery(view: CallView): URLSearchParams {
  const { sort, page, ...filters } = view;
  const q = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  if (sort !== DEFAULT_SORT) q.set("sort", sort);
  if (page > 1) q.set("page", String(page));
  return q;
}

/** The filters as the API takes them; the same for the list, the summary and the export. */
export function apiFilters(view: CallView): CallsFilters {
  return {
    search: view.search.trim() || undefined,
    direction: view.direction || undefined,
    outcome: view.outcome || undefined,
    created_by: view.by ? Number(view.by) : undefined,
    date_from: view.from || undefined,
    date_to: view.to || undefined,
  };
}

/* ------------------------------------------------- date presets */

export type DatePreset = "today" | "last7" | "month";

/** The days each preset covers, today included. `today` is the Nepal date. */
export function presetDays(today: string): Record<DatePreset, { from: string; to: string }> {
  return {
    today: { from: today, to: today },
    last7: { from: addDays(today, -6), to: today },
    month: { from: `${today.slice(0, 8)}01`, to: today },
  };
}
