import { useQueries } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { SourceIcon } from "@/components/source-icon";
import { Skeleton } from "@/components/ui/skeleton";
import { leadDisplayName } from "@/data/lead-adapters";
import { useCounselingSummary } from "@/hooks/use-online-counseling";
import { KEY_ORIGINS, ORIGINS } from "@/lib/lead-origin";
import { relativeToToday } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { leadsService, type OriginCounts } from "@/services/leads.service";
import type { ApiLead, ApiLeadOrigin } from "@/types/leads-api";

const LATEST = 4;

function Counts({ origin, counts }: { origin: ApiLeadOrigin; counts?: OriginCounts }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <span className="text-muted-foreground">
        Today <span className="text-foreground font-semibold tabular-nums">{counts?.today ?? 0}</span>
      </span>
      <span className="text-muted-foreground">
        7 days <span className="text-foreground font-semibold tabular-nums">{counts?.week ?? 0}</span>
      </span>
      {(counts?.new ?? 0) > 0 && (
        <Link
          to={`/leads?tab=new&origin=${origin}`}
          className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800 hover:underline dark:bg-amber-950 dark:text-amber-300"
        >
          {counts?.new} not answered
        </Link>
      )}
    </div>
  );
}

function LeadRows({ leads, loading, origin }: { leads: ApiLead[]; loading: boolean; origin: ApiLeadOrigin }) {
  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    );
  }
  if (leads.length === 0) return <p className="text-muted-foreground py-3 text-sm">No leads yet</p>;
  return (
    <ul className="-mx-2">
      {leads.map((l) => (
        <li key={l.id}>
          <Link
            to={`/leads/${l.id}`}
            className="hover:bg-background/70 flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors"
          >
            {origin === "social" && <SourceIcon name={l.source_name} className="size-4" />}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{leadDisplayName(l)}</span>
              {l.primary_course?.name && (
                <span className="text-muted-foreground block truncate text-xs">{l.primary_course.name}</span>
              )}
            </span>
            <span className="text-muted-foreground shrink-0 text-xs">{relativeToToday(l.created_at)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Online counseling also has its sessions: today's, and bookings with no lead yet. */
function Sessions() {
  const summary = useCounselingSummary(null);
  const counts = summary.data?.ready ? summary.data.counts : null;
  if (!counts) return null;
  return (
    <Link
      to="/online-counseling"
      className="bg-background/70 hover:bg-background flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs transition-colors"
    >
      <span>
        Sessions today <span className="font-semibold tabular-nums">{counts.today}</span>
      </span>
      {counts.no_lead > 0 ? (
        <span className="font-medium text-violet-700 dark:text-violet-300">{counts.no_lead} not added as lead</span>
      ) : (
        <span className="text-muted-foreground">Next 7 days {counts.next_7_days}</span>
      )}
    </Link>
  );
}

/**
 * Walk-in, online counseling and social leads, each in its own colour:
 * how many came this month, today and in 7 days, how many nobody has answered,
 * and the newest few. Walk-ins come first and stand out.
 */
export function OriginCards({
  byOrigin,
  loading,
}: {
  byOrigin?: Record<ApiLeadOrigin, OriginCounts>;
  loading: boolean;
}) {
  const latest = useQueries({
    queries: KEY_ORIGINS.map((origin) => ({
      queryKey: ["leads", "dashboard-origin", origin],
      queryFn: () => leadsService.list({ page: 1, page_size: LATEST, ordering: "-created_at", origin }),
    })),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr_1fr]">
      {KEY_ORIGINS.map((origin, i) => {
        const style = ORIGINS[origin];
        const Icon = style.icon;
        const counts = byOrigin?.[origin];
        const featured = origin === "walk_in";
        return (
          <section
            key={origin}
            className={cn(
              "relative flex flex-col gap-4 overflow-hidden rounded-xl border p-5 pt-6",
              featured
                ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/20"
                : "bg-card",
            )}
          >
            <span className={cn("absolute inset-x-0 top-0 h-1", style.accent)} aria-hidden />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", style.tile)}>
                  <Icon className="size-5" />
                </span>
                <div>
                  <h2 className="font-headline text-base leading-tight font-semibold">{style.label}</h2>
                  <p className="text-muted-foreground text-xs">This month</p>
                </div>
              </div>
              <Link
                to={`/leads?origin=${origin}`}
                className="text-brand inline-flex shrink-0 items-center text-sm font-medium hover:underline"
              >
                View all <ChevronRight className="size-4" />
              </Link>
            </div>
            {loading ? (
              <Skeleton className="h-9 w-20" />
            ) : (
              <p className="font-headline text-3xl font-semibold tabular-nums">{counts?.month ?? 0}</p>
            )}
            {!loading && <Counts origin={origin} counts={counts} />}
            {origin === "counseling" && <Sessions />}
            <div className="border-t pt-3">
              <LeadRows leads={latest[i].data?.results ?? []} loading={latest[i].isLoading} origin={origin} />
            </div>
          </section>
        );
      })}
    </div>
  );
}
