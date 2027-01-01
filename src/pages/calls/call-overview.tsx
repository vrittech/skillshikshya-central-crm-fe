import { DailyBarChart, type DailyDatum, MeterList } from "@/components/charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDuration } from "@/lib/leads-format";
import type { CallsSummary } from "@/types/calls-api";

/** More days than this are shown by month. */
const MAX_DAY_COLUMNS = 62;

/** 90 → "1 min 30 sec", 8100 → "2 h 15 min". */
function talkTime(seconds: number) {
  if (!seconds) return "0 min";
  if (seconds < 3600) return formatDuration(seconds);
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** One column per day from the first to the last day with calls, or per month for a long range. */
function chartData(byDay: CallsSummary["by_day"]): DailyDatum[] {
  if (!byDay.length) return [];
  const calls = new Map(byDay.map((d) => [d.date, d.calls]));
  const days: DailyDatum[] = [];
  const end = new Date(`${byDay[byDay.length - 1].date}T00:00:00Z`);
  for (const day = new Date(`${byDay[0].date}T00:00:00Z`); day <= end; day.setUTCDate(day.getUTCDate() + 1)) {
    const date = day.toISOString().slice(0, 10);
    days.push({ date, value: calls.get(date) ?? 0 });
  }
  if (days.length <= MAX_DAY_COLUMNS) return days;
  const months = new Map<string, number>();
  for (const { date, value } of days) {
    const month = date.slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + value);
  }
  return [...months].map(([date, value]) => ({ date, value }));
}

function Kpi({ label, value, sub, loading }: { label: string; value: string | number; sub?: string; loading: boolean }) {
  return (
    <Card className="gap-2 py-5">
      <CardHeader>
        <CardDescription className="text-muted-foreground text-sm">{label}</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <>
            <p className="text-2xl font-semibold tabular-nums">{value}</p>
            {sub && <p className="text-muted-foreground mt-1 text-xs">{sub}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Totals, calls per day and top callers for the filtered calls. */
export function CallOverview({ summary: s, loading }: { summary: CallsSummary | undefined; loading: boolean }) {
  // No data and not loading means the request failed: show dashes, never a false zero.
  const show = (value: (summary: CallsSummary) => string | number) => (s ? value(s) : "—");
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi
          label="Total calls"
          value={show((d) => d.calls)}
          sub={s && `${s.outbound} outbound · ${s.inbound} inbound`}
          loading={loading}
        />
        <Kpi label="Talk time" value={show((d) => talkTime(d.talk_seconds))} loading={loading} />
        <Kpi
          label="Average duration"
          value={show((d) => formatDuration(d.average_seconds))}
          loading={loading}
        />
        <Kpi
          label="Connect rate"
          value={show((d) => `${d.connect_rate}%`)}
          sub={s && `${s.connected_calls} connected`}
          loading={loading}
        />
        <Kpi label="Leads called" value={show((d) => d.leads)} loading={loading} />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Calls per day</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto pt-2">
            {loading ? (
              <Skeleton className="h-48 w-full" />
            ) : s?.by_day.length ? (
              <DailyBarChart data={chartData(s.by_day)} unit={["call", "calls"]} emptyText="No calls." />
            ) : (
              <p className="text-muted-foreground py-16 text-center text-sm">No calls to chart.</p>
            )}
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-base">Top callers</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-48 w-full" />
            ) : s?.by_user.length ? (
              <MeterList
                rows={s.by_user.map((u) => ({
                  // Two users may share a name; the id keeps their rows apart.
                  label: s.by_user.some((o) => o !== u && o.name === u.name) ? `${u.name} (#${u.user_id})` : u.name,
                  value: u.calls,
                  share: Math.round((u.calls * 100) / s.calls),
                }))}
              />
            ) : (
              <p className="text-muted-foreground py-16 text-center text-sm">No callers yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
