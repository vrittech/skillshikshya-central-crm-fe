/** Checks src/lib/calls-view.ts: the address, the date ranges and the chart columns. Run: npm run check:calls */
import assert from "node:assert/strict";
import {
  DEFAULT_VIEW,
  addDays,
  chartColumns,
  daysOf,
  filtersOf,
  isFiltered,
  nextSort,
  orderingOf,
  readView,
  showingText,
  writeView,
} from "../src/lib/calls-view";

const TODAY = "2026-10-28";
let checks = 0;
const same = (actual: unknown, expected: unknown, what: string) => {
  assert.deepEqual(actual, expected, what);
  checks += 1;
};

// The address: defaults are left out, and a view survives the round trip.
same(writeView(DEFAULT_VIEW).toString(), "", "the default view has an empty address");
const view = {
  ...DEFAULT_VIEW,
  search: "sita",
  direction: "outbound" as const,
  outcome: "Interested",
  by: "5",
  branch: "2",
  range: "custom" as const,
  from: "2026-10-01",
  to: "2026-10-15",
  sort: "duration_seconds" as const,
  page: 3,
};
same(readView(writeView(view)), view, "a view survives the address");
same(readView(new URLSearchParams("range=7d&from=2026-01-01")).from, "", "from/to only count with a custom range");
same(
  readView(new URLSearchParams("dir=sideways&sort=name&page=-2&by=abc&range=decade&branch=1;drop")),
  DEFAULT_VIEW,
  "nonsense in the address falls back to the default",
);
same(readView(new URLSearchParams("page=2.5")).page, 1, "a page must be a whole number");

// Date ranges, in Nepal days.
same(daysOf({ range: "today", from: "", to: "" }, TODAY), { from: TODAY, to: TODAY }, "today");
same(daysOf({ range: "7d", from: "", to: "" }, TODAY), { from: "2026-10-22", to: TODAY }, "last 7 days counts today");
same(daysOf({ range: "month", from: "", to: "" }, TODAY), { from: "2026-10-01", to: TODAY }, "this month");
same(daysOf({ range: "7d", from: "", to: "" }, "2027-01-02"), { from: "2026-12-27", to: "2027-01-02" }, "across a year");
same(daysOf({ range: "all", from: "", to: "" }, TODAY), { from: "", to: "" }, "all time");
same(addDays("2028-02-28", 1), "2028-02-29", "leap day");
same(addDays("2026-03-01", -1), "2026-02-28", "back over a month");

// What the API is asked for.
same(filtersOf(DEFAULT_VIEW, TODAY), {
  search: undefined, direction: undefined, outcome: undefined, created_by: undefined,
  branch_id: undefined, date_from: undefined, date_to: undefined,
}, "no filters");
same(filtersOf({ ...view, range: "today" }, TODAY), {
  search: "sita", direction: "outbound", outcome: "Interested", created_by: 5,
  branch_id: 2, date_from: TODAY, date_to: TODAY,
}, "every filter");

same(isFiltered(DEFAULT_VIEW), false, "the default view is not filtered");
same(isFiltered({ ...DEFAULT_VIEW, sort: "duration_seconds", page: 4 }), false, "sort and page are not filters");
same(isFiltered({ ...DEFAULT_VIEW, range: "today" }), true, "a date range is a filter");
same(isFiltered({ ...DEFAULT_VIEW, search: "  " }), false, "blank search is not a filter");

// Sorting.
same(nextSort("-call_timestamp", "call_timestamp"), "call_timestamp", "second click reverses");
same(nextSort("call_timestamp", "call_timestamp"), "-call_timestamp", "third click goes back");
same(nextSort("-call_timestamp", "duration_seconds"), "-duration_seconds", "a new column starts longest first");

same(orderingOf("-call_timestamp"), "-call_timestamp", "time sorts go as they are");
same(orderingOf("duration_seconds"), "duration_seconds,-call_timestamp", "equal durations: newest first");

// Chart columns.
const byDay = [
  { date: "2026-10-25", calls: 3, seconds: 100 },
  { date: "2026-10-28", calls: 5, seconds: 300 },
];
same(chartColumns(byDay, "", ""), [
  { date: "2026-10-25", value: 3 }, { date: "2026-10-26", value: 0 },
  { date: "2026-10-27", value: 0 }, { date: "2026-10-28", value: 5 },
], "days with no calls are filled in");
same(chartColumns(byDay, "2026-10-24", "2026-10-29").length, 6, "the picked days are all drawn");
same(chartColumns([], "", ""), [], "no calls, no days");
same(chartColumns([], TODAY, TODAY), [{ date: TODAY, value: 0 }], "an empty day still has its column");
const year = chartColumns([{ date: "2026-01-15", calls: 2, seconds: 1 }, { date: "2026-10-28", calls: 5, seconds: 1 }], "", "");
same(year.length, 10, "a long stretch is by month");
same([year[0], year[9]], [{ date: "2026-01", value: 2 }, { date: "2026-10", value: 5 }], "months add up their days");
same(chartColumns(byDay, "", "").reduce((n, d) => n + d.value, 0), 8, "columns add up to the total");

// Pager text.
same(showingText(2, 20, 128), "Showing 21–40 of 128", "page 2");
same(showingText(7, 20, 128), "Showing 121–128 of 128", "last page");
same(showingText(1, 20, 0), "No calls", "empty");

console.log(`calls-view: ${checks} checks passed`);
