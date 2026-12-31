import { DailyBarChart, MeterList, type MeterRow } from "@/components/charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { chartColumns } from "@/lib/calls-view";
import { formatClock } from "@/lib/leads-format";
import type { CallsSummary } from "@/types/calls-api";

/** 30210 → "8 h 23 min", 435 → "7 min 15 sec", 0 → "0 min". */
function talkTime(seconds: number) {
  if (seconds < 3600) {
    const s = seconds % 60;
    return s ? `${Math.floor(seconds / 60)} min ${s} sec` : `${seconds / 60} min`;
  }
  const minutes = Math.round(seconds / 60);
  const m = minutes % 60;
  return m ? `${Math.floor(minutes / 60)} h ${m} min` : `${minutes / 60} h`;
}

function Kpi({ label, value, sub, loading }: { label: string; value: string; sub: string; loading: boolean }) {
  return (
    <Card className="gap-2 py-5">
      <CardHeader>
        <CardDescription className="text-sm text-neutral-500">{label}</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <>
            <Skeleton className="h-8 w-24" />
            <Skeleton className="mt-2 h-3.5 w-32" />
          </>
        ) : (
          <>
            <p className="text-2xl font-semibold tabular-nums">{value}</p>
            <p className="text-muted-foreground mt-1 text-xs">{sub}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Panel({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <Card className="gap-5">
      <CardHeader className="space-y-1">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{sub}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1">{children}</CardContent>
    </Card>
  );
}

const ZERO: CallsSummary = {
  total_calls: 0, inbound: 0, outbound: 0, whatsapp: 0, total_seconds: 0, total_formatted: "00:00:00",
  avg_seconds: 0, connected_calls: 0, connect_rate: 0, leads: 0, by_day: [], by_user: [],
};

/**
 * The figures above the list, for the same filters as the list: four cards,
 * calls per day and the ten people who logged the most calls.
 * `from` / `to` are the days picked (YYYY-MM-DD, "" for no limit): the chart
 * draws all of them, with or without calls.
 */
export function CallsOverview({
  summary,
  loading,
  failed,
  from,
  to,
}: {
  summary: CallsSummary | undefined;
  loading: boolean;
  /** The figures could not be loaded: the cards say so instead of showing 0. */
  failed: boolean;
  from: string;
  to: string;
}) {
  const s = summary ?? ZERO;
  const dash = failed && !summary;
  const directions = [
    `${s.outbound} outbound`,
    `${s.inbound} inbound`,
    ...(s.whatsapp ? [`${s.whatsapp} WhatsApp`] : []),
  ].join(" · ");
  const columns = chartColumns(s.by_day, from, to);
  const callers: MeterRow[] = s.by_user.map((u) => ({
    label: u.name,
    value: u.calls,
    share: s.total_calls ? Math.round((u.calls / s.total_calls) * 100) : 0,
    muted: u.user_id == null,
  }));

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label="Total calls"
          value={dash ? "—" : s.total_calls.toLocaleString("en-IN")}
          sub={dash ? "Couldn't load" : directions}
          loading={loading}
        />
        <Kpi
          label="Talk time"
          value={dash ? "—" : talkTime(s.total_seconds)}
          sub={dash ? "Couldn't load" : `${s.total_formatted} · ${s.leads} ${s.leads === 1 ? "lead" : "leads"}`}
          loading={loading}
        />
        <Kpi
          label="Average duration"
          value={dash ? "—" : formatClock(s.avg_seconds)}
          sub={dash ? "Couldn't load" : "Per call, every call counted"}
          loading={loading}
        />
        <Kpi
          label="Connect rate"
          value={dash ? "—" : `${Math.round(s.connect_rate * 100)}%`}
          sub={dash ? "Couldn't load" : `${s.connected_calls} of ${s.total_calls} lasted more than 0 sec`}
          loading={loading}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-5">
        <div className="min-w-0 lg:col-span-3">
          <Panel title="Calls per day" sub="By Nepal day">
            {loading ? (
              <Skeleton className="h-52 w-full" />
            ) : (
              <DailyBarChart data={columns} unit={["call", "calls"]} emptyText="No calls to chart" />
            )}
          </Panel>
        </div>
        <div className="min-w-0 lg:col-span-2">
          <Panel title="Top callers" sub="Most calls logged, up to 10">
            {loading ? (
              <div className="space-y-3.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-8 w-full" />
                ))}
              </div>
            ) : callers.length ? (
              <MeterList rows={callers} format={(v) => `${v.toLocaleString("en-IN")} ${v === 1 ? "call" : "calls"}`} />
            ) : (
              <p className="text-muted-foreground grid h-44 place-items-center text-sm">No calls to rank</p>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
