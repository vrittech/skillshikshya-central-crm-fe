import { DailyBarChart, MeterList } from "@/components/charts";
import { ErrorState } from "@/components/states/error-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useCallsSummary } from "@/hooks/use-calls";
import { callsChart } from "@/lib/call-chart";
import { formatDuration } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import type { CallsFilters, CallsSummary } from "@/types/calls-api";

/** 90 → "1 min 30 sec", 8100 → "2 h 15 min". */
function talkTime(seconds: number) {
  if (seconds === 0) return "0 min";
  if (seconds < 3600) return formatDuration(seconds);
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

function directions(s: CallsSummary) {
  const parts = [`${s.inbound} inbound`, `${s.outbound} outbound`];
  // Neither inbound nor outbound, so the three add up to the total.
  if (s.whatsapp) parts.push(`${s.whatsapp} WhatsApp`);
  return parts.join(" · ");
}

function Kpi({ label, value, sub }: { label: string; value?: string | number; sub?: string }) {
  return (
    <Card className="gap-2 py-5">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
      </CardHeader>
      <CardContent>
        {value === undefined ? (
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

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="gap-5">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex-1">{children}</CardContent>
    </Card>
  );
}

/** Totals, calls per day and top callers, for the calls the filters pick. */
export function CallsSummaryCards({ filters }: { filters: CallsFilters }) {
  const summary = useCallsSummary(filters);
  const s = summary.data;

  if (summary.isError && !s) {
    return <ErrorState title="Couldn't load the totals." onRetry={() => void summary.refetch()} />;
  }

  const days = s && callsChart(s.by_day, filters.date_from ?? "", filters.date_to ?? "");
  const byMonth = days?.[0]?.date.length === 7;

  return (
    <div className={cn("space-y-3 transition-opacity", summary.isPlaceholderData && "opacity-60")}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total calls" value={s?.total_calls} sub={s && directions(s)} />
        <Kpi label="Talk time" value={s && talkTime(s.total_seconds)} sub={s && `${s.leads} ${s.leads === 1 ? "lead" : "leads"} called`} />
        <Kpi
          label="Average duration"
          value={s && (s.avg_seconds ? formatDuration(s.avg_seconds) : "0 sec")}
          sub="Unanswered calls included"
        />
        <Kpi
          label="Connect rate"
          value={s && `${Math.round(s.connect_rate * 100)}%`}
          sub={s && `${s.connected_calls} of ${s.total_calls} connected`}
        />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={byMonth ? "Calls per month" : "Calls per day"}>
          {days ? (
            <DailyBarChart data={days} unit={["call", "calls"]} emptyText="No calls to show." />
          ) : (
            <Skeleton className="h-48 w-full" />
          )}
        </Panel>
        <Panel title="Top callers">
          <TopCallers summary={s} />
        </Panel>
      </div>
    </div>
  );
}

function TopCallers({ summary }: { summary?: CallsSummary }) {
  if (!summary) return <Skeleton className="h-48 w-full" />;
  if (summary.by_user.length === 0) {
    return <p className="text-muted-foreground grid h-full min-h-32 place-items-center text-sm">No calls to show.</p>;
  }
  return (
    <MeterList
      rows={summary.by_user.map((user) => ({
        id: user.user_id ?? "unknown",
        label: user.name,
        value: user.calls,
        share: Math.round((user.calls / summary.total_calls) * 100),
        muted: user.user_id === null,
      }))}
    />
  );
}
