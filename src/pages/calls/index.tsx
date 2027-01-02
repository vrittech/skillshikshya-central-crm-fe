import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Plus, Search } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { DailyBarChart, MeterList } from "@/components/charts";
import { DateRange } from "@/components/date-range";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRole } from "@/context/role";
import { useCalls, useCallsSummary } from "@/hooks/use-calls";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { useUsers } from "@/hooks/use-users";
import { apiErrorMessage } from "@/lib/api";
import { formatClock, formatDateTime, formatDuration, formatPhone, nepalToday } from "@/lib/leads-format";
import { CallPanel } from "@/pages/calls/call-panel";
import { Recording } from "@/pages/calls/recording";
import { DIRECTION_LABEL } from "@/lib/call-direction";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { LogCallDialog } from "@/pages/leads/components/log-call-dialog";
import { callsService } from "@/services/calls.service";
import type { ApiCall, CallsFilters, CallsSummary } from "@/types/calls-api";

const PAGE_SIZE = 20;
const COLS = 8;
const FILTER_KEYS = ["search", "direction", "outcome", "created_by", "date_from", "date_to", "range"];

/** "2026-12-30" moved by whole days. */
function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The dates a preset stands for, so a shared "Today" link stays on today. */
function rangeDates(range: string, from: string, to: string) {
  const today = nepalToday();
  if (range === "today") return [today, today];
  if (range === "week") return [addDays(today, -6), today];
  if (range === "month") return [`${today.slice(0, 8)}01`, today];
  return [from, to];
}

/** Every day from the first to the last, with 0 for days without calls (90 at most). */
function dailySeries(perDay: CallsSummary["per_day"]) {
  if (!perDay.length) return [];
  const byDay = new Map(perDay.map((d) => [d.date, d.calls]));
  const last = perDay[perDay.length - 1].date;
  const earliest = addDays(last, -89);
  const series = [];
  for (let day = perDay[0].date > earliest ? perDay[0].date : earliest; day <= last; day = addDays(day, 1)) {
    series.push({ date: day, value: byDay.get(day) ?? 0 });
  }
  return series;
}

/** 90 → "1 min 30 sec", 8100 → "2 h 15 min". */
function talkTime(seconds: number | undefined) {
  if (!seconds) return "0 min";
  if (seconds < 3600) return formatDuration(seconds);
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

function Kpi({
  label,
  value,
  sub,
  loading,
}: {
  label: string;
  value: string | number | undefined;
  sub?: string;
  loading: boolean;
}) {
  return (
    <Card className="gap-2 py-5">
      <CardHeader>
        <CardDescription className="text-sm text-neutral-500">
          {label}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <>
            <p className="text-2xl font-semibold tabular-nums">{value ?? 0}</p>
            {sub && <p className="text-muted-foreground mt-1 text-xs">{sub}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Pager({
  page,
  count,
  shown,
  onPage,
}: {
  page: number;
  count: number;
  shown: number;
  onPage: (next: number) => void;
}) {
  if (!count) return null;
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  return (
    <div className="bg-muted/50 flex flex-wrap items-center justify-between gap-2 border-t px-6 py-3">
      <span className="text-muted-foreground text-sm">
        Showing {(page - 1) * PAGE_SIZE + 1}–{(page - 1) * PAGE_SIZE + shown} of {count}
      </span>
      <div className="flex items-center gap-2">
        <Button aria-keyshortcuts="[" aria-label="Previous page" variant="ghost" size="icon" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft />
        </Button>
        <span className="text-muted-foreground text-sm">
          {page} / {totalPages}
        </span>
        <Button aria-keyshortcuts="]" aria-label="Next page"
          variant="ghost"
          size="icon"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

function CallRow({ call, onOpen }: { call: ApiCall; onOpen: () => void }) {
  return (
    <TableRow
      className="cursor-pointer"
      onClick={(e) => {
        // Links and the recording player keep their own click.
        if (!(e.target as HTMLElement).closest("a, button, audio, input")) onOpen();
      }}
    >
      <TableCell className="pl-6 whitespace-nowrap">
        <button type="button" className="cursor-pointer hover:underline" onClick={onOpen}>
          {formatDateTime(call.call_timestamp)}
        </button>
      </TableCell>
      <TableCell className="whitespace-nowrap">{DIRECTION_LABEL[call.direction]}</TableCell>
      <TableCell>
        <Link to={`/leads/${call.lead}`} className="font-semibold hover:underline">
          {call.lead_name}
        </Link>
        <p className="text-muted-foreground font-mono text-xs">{call.lead_reference_number}</p>
      </TableCell>
      <TableCell className="whitespace-nowrap">{call.phone_number ? formatPhone(call.phone_number) : "—"}</TableCell>
      <TableCell className="whitespace-nowrap">{call.created_by_name ?? "—"}</TableCell>
      <TableCell className="tabular-nums">{formatClock(call.duration_seconds).padStart(5, "0")}</TableCell>
      <TableCell>{call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}</TableCell>
      <TableCell className="pr-6 whitespace-nowrap">
        <Recording call={call} />
      </TableCell>
    </TableRow>
  );
}

function SortHead({
  field,
  label,
  ordering,
  onSort,
  className,
}: {
  field: "call_timestamp" | "duration_seconds";
  label: string;
  ordering: string;
  onSort: (next: string) => void;
  className?: string;
}) {
  const active = ordering.replace("-", "") === field;
  const descending = ordering.startsWith("-");
  const Arrow = descending ? ArrowDown : ArrowUp;
  return (
    <TableHead className={className} aria-sort={active ? (descending ? "descending" : "ascending") : undefined}>
      <button
        type="button"
        className="inline-flex cursor-pointer items-center gap-1"
        onClick={() => onSort(active && descending ? field : `-${field}`)}
      >
        {label}
        {active && <Arrow className="size-3.5" />}
      </button>
    </TableHead>
  );
}

export default function CallsPage() {
  const users = useUsers(1, 100, "", true);
  const statusesQ = useLeadStatuses();
  const { can } = useRole();
  const [adding, setAdding] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<ApiCall | null>(null);

  // Filters, sort and page live in the URL, so a reload or a shared link shows the same view.
  const [params, setParams] = useSearchParams();
  const get = (key: string) => params.get(key) ?? "";
  function change(next: Record<string, string>) {
    setParams(
      (current) => {
        const merged = new URLSearchParams(current);
        if (!("page" in next)) merged.delete("page");
        for (const [key, value] of Object.entries(next)) {
          if (value && value !== "all") merged.set(key, value);
          else merged.delete(key);
        }
        return merged;
      },
      { replace: true },
    );
  }

  const search = useDebouncedValue(get("search").trim(), 300);
  const range = get("range") || (get("date_from") || get("date_to") ? "custom" : "all");
  const [from, to] = rangeDates(range, get("date_from"), get("date_to"));
  const ordering = (get("ordering") || "-call_timestamp") as NonNullable<CallsFilters["ordering"]>;
  const page = Math.max(1, Number(get("page")) || 1);

  const filters: CallsFilters = {
    search: search || undefined,
    direction: (get("direction") || undefined) as CallsFilters["direction"],
    outcome: get("outcome") || undefined,
    created_by: Number(get("created_by")) || undefined,
    date_from: from || undefined,
    date_to: to || undefined,
  };
  const filtered = FILTER_KEYS.some((key) => params.has(key));

  const list = useCalls({ ...filters, ordering, page, page_size: PAGE_SIZE });
  const summary = useCallsSummary(filters);
  const s = summary.data;
  const rows = list.data?.results ?? [];
  const count = list.data?.count ?? 0;
  const days = dailySeries(s?.per_day ?? []);

  async function exportCsv() {
    setExporting(true);
    try {
      await callsService.exportCsv({ ...filters, search: get("search").trim() || undefined, ordering });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Couldn't export the calls. Try again."));
    } finally {
      setExporting(false);
    }
  }

  const picker = (key: string, all: string, options: [string, string][], width: string) => (
    <Select value={get(key) || "all"} onValueChange={(v) => change({ [key]: v })}>
      <SelectTrigger className={width} aria-label={all}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{all}</SelectItem>
        {options.map(([value, label]) => (
          <SelectItem key={value} value={value}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Calls</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" loading={exporting} disabled={exporting} onClick={() => void exportCsv()}>
            <Download /> Export CSV
          </Button>
          {can("leads.log_activity") && (
            <Button aria-keyshortcuts="N" variant="brand" onClick={() => setAdding(true)}>
              <Plus /> Add call
            </Button>
          )}
        </div>
      </div>

      <LogCallDialog open={adding} onClose={() => setAdding(false)} pickLead />

      {summary.isError ? (
        <ErrorState title="Couldn't load the totals." onRetry={() => void summary.refetch()} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi
              label="Total calls"
              value={s?.calls}
              sub={
                s &&
                `${s.inbound} inbound, ${s.outbound} outbound${s.whatsapp ? `, ${s.whatsapp} WhatsApp` : ""}`
              }
              loading={summary.isLoading}
            />
            <Kpi label="Talk time" value={talkTime(s?.talk_seconds)} loading={summary.isLoading} />
            <Kpi
              label="Average duration"
              value={formatDuration(s?.average_seconds) === "—" ? "0 sec" : formatDuration(s?.average_seconds)}
              loading={summary.isLoading}
            />
            <Kpi
              label="Connect rate"
              value={`${s?.connect_rate ?? 0}%`}
              sub={s && `${s.connected} connected`}
              loading={summary.isLoading}
            />
          </div>
          <div className="grid gap-3 lg:grid-cols-[2fr_1fr]">
            <div className="bg-card min-w-0 rounded-lg border p-4">
              <h2 className="mb-3 font-medium">Calls per day</h2>
              {days.length ? (
                <DailyBarChart data={days} unit={["call", "calls"]} emptyText="No calls to chart." />
              ) : (
                <EmptyState variant="inline" title="No calls to chart." />
              )}
            </div>
            <div className="bg-card min-w-0 rounded-lg border p-4">
              <h2 className="mb-3 font-medium">Top callers</h2>
              {s?.top_callers.length ? (
                <MeterList
                  rows={s.top_callers.map((c) => ({
                    label: c.caller || "Unknown",
                    value: c.calls,
                    share: Math.round((100 * c.calls) / s.calls),
                  }))}
                />
              ) : (
                <EmptyState variant="inline" title="No callers yet." />
              )}
            </div>
          </div>
        </>
      )}

      <div className="bg-card min-w-0 overflow-hidden rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 border-b p-4">
          <div className="relative min-w-[14rem] flex-1">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              placeholder="Search lead, phone, caller, notes"
              aria-label="Search calls"
              className="pl-9"
              value={get("search")}
              onChange={(e) => change({ search: e.target.value })}
            />
          </div>
          <Select
            value={range}
            onValueChange={(v) =>
              change({ range: v, date_from: v === "custom" ? from : "", date_to: v === "custom" ? to : "" })
            }
          >
            <SelectTrigger className="w-36" aria-label="Date range">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any date</SelectItem>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="week">Last 7 days</SelectItem>
              <SelectItem value="month">This month</SelectItem>
              <SelectItem value="custom">Custom</SelectItem>
            </SelectContent>
          </Select>
          {range === "custom" && (
            <DateRange
              className="flex-wrap"
              from={from}
              to={to}
              onFromChange={(v) => change({ range: "custom", date_from: v })}
              onToChange={(v) => change({ range: "custom", date_to: v })}
            />
          )}
          {picker("direction", "All directions", Object.entries(DIRECTION_LABEL), "w-36")}
          {picker(
            "outcome",
            "All outcomes",
            (statusesQ.data?.results ?? []).map((st) => [st.name, st.name]),
            "w-44",
          )}
          {picker("created_by", "Everyone", (users.data?.results ?? []).map((u) => [String(u.id), u.name]), "w-44")}
          {filtered && (
            <Button variant="ghost" size="sm" onClick={() => setParams({}, { replace: true })}>
              Clear filters
            </Button>
          )}
        </div>

        {list.isError ? (
          <ErrorState
            className="m-4"
            title="Couldn't load the calls."
            onRetry={() => (page > 1 ? change({ page: "" }) : void list.refetch())}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <SortHead className="pl-6" field="call_timestamp" label="When" ordering={ordering} onSort={(v) => change({ ordering: v })} />
                <TableHead>Direction</TableHead>
                <TableHead>Lead</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Logged by</TableHead>
                <SortHead field="duration_seconds" label="Duration" ordering={ordering} onSort={(v) => change({ ordering: v })} />
                <TableHead>Outcome</TableHead>
                <TableHead className="pr-6">Recording</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.isLoading &&
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={COLS} className="pl-6">
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {!list.isLoading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={COLS} className="text-muted-foreground py-10 pl-6">
                    {filtered ? "No calls match these filters." : "No calls yet."}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((c) => (
                <CallRow key={c.id} call={c} onOpen={() => setSelected(c)} />
              ))}
            </TableBody>
          </Table>
        )}
        {!list.isError && (
          <Pager page={page} count={count} shown={rows.length} onPage={(p) => change({ page: String(p) })} />
        )}
      </div>

      <CallPanel call={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
