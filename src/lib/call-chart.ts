import type { DailyDatum } from "@/components/charts";
import { addDays } from "@/lib/tasks";
import type { CallsByDay } from "@/types/calls-api";

/** More days than this don't fit as bars, so the chart goes by month. */
const MAX_DAYS = 62;

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
const nextMonth = (month: string) => addDays(`${month}-01`, 31).slice(0, 7);

/**
 * Bars for the calls chart. The API leaves out days with no calls; they are
 * put back as zeros, from the filter's first day (`from`) to its last (`to`),
 * or from the first to the last call when the filter has no limit.
 */
export function callsChart(byDay: CallsByDay[], from: string, to: string): DailyDatum[] {
  if (byDay.length === 0) return [];
  const first = byDay[0].date;
  const last = byDay[byDay.length - 1].date;
  const start = from || first;
  const end = to || last;

  if (daysBetween(start, end) <= MAX_DAYS) return bars(byDay, start, end, (day) => addDays(day, 1));

  // By month only from the first call to the last: a filter can start years before.
  const byMonth = byDay.map((day) => ({ ...day, date: day.date.slice(0, 7) }));
  return bars(byMonth, first.slice(0, 7), last.slice(0, 7), nextMonth);
}

function bars(rows: CallsByDay[], start: string, end: string, next: (date: string) => string): DailyDatum[] {
  const calls = new Map<string, number>();
  for (const row of rows) calls.set(row.date, (calls.get(row.date) ?? 0) + row.calls);
  const result: DailyDatum[] = [];
  for (let date = start; date <= end; date = next(date)) result.push({ date, value: calls.get(date) ?? 0 });
  return result;
}
