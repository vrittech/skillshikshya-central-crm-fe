import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  MessageCircle,
  PhoneIncoming,
  PhoneOutgoing,
  PlayCircle,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Chip } from "@/components/chips";
import { DailyBarChart, MeterList } from "@/components/charts";
import { DateRange } from "@/components/date-range";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useRole } from "@/context/role";
import { LogCallDialog } from "@/pages/leads/components/log-call-dialog";
import { useCallBranches, useCallSummary, useCalls } from "@/hooks/use-calls";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { useUsers } from "@/hooks/use-users";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import { CallDetailSheet } from "./call-detail-sheet";
import { apiErrorMessage } from "@/lib/api";
import {
  NEPAL_OFFSET,
  formatDateTime,
  formatDuration,
  formatPhone,
  nepalToday,
} from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import { callsService } from "@/services/calls.service";
import type { ApiCall, CallsFilters, CallsParams } from "@/types/calls-api";

const PAGE_SIZE = 20;
const COLS = 8;

type SortField = "call_timestamp" | "duration_seconds";

/** 90 → "1 min 30 sec", 8100 → "2 h 15 min". */
function talkTime(seconds: number | undefined) {
  if (!seconds) return "0 min";
  if (seconds < 3600) return formatDuration(seconds);
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

function pct(value: number) {
  return `${Math.round(value * 100)}%`;
}

function mmss(total: number) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** YYYY-MM-DD shifted by whole days. */
function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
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
        <CardDescription className="text-sm text-muted-foreground">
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

function SortButton({
  label,
  field,
  sortField,
  sortDesc,
  onSort,
}: {
  label: string;
  field: SortField;
  sortField: SortField;
  sortDesc: boolean;
  onSort: (field: SortField) => void;
}) {
  const active = sortField === field;
  const Icon = sortDesc ? ArrowDown : ArrowUp;
  return (
    <button
      type="button"
      onClick={() => onSort(field)}
      aria-label={`Sort by ${label}${active ? (sortDesc ? ", descending" : ", ascending") : ""}`}
      className={cn(
        "inline-flex cursor-pointer items-center gap-1 whitespace-nowrap hover:underline",
        active && "text-foreground",
      )}
    >
      {label}
      {active && <Icon className="size-3" />}
    </button>
  );
}

function CallRow({ call, onOpen }: { call: ApiCall; onOpen: (call: ApiCall) => void }) {
  const outbound = call.direction === "outbound";
  const whatsapp = call.direction === "whatsapp";
  const DirectionIcon = whatsapp ? MessageCircle : outbound ? PhoneOutgoing : PhoneIncoming;
  return (
    <TableRow
      className="cursor-pointer"
      onClick={() => onOpen(call)}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onOpen(call);
        }
      }}
    >
      <TableCell className="pl-6 whitespace-nowrap">{formatDateTime(call.call_timestamp)}</TableCell>
      <TableCell className="whitespace-nowrap">
        <span className="inline-flex items-center gap-1.5">
          <DirectionIcon
            className={cn("size-4", outbound ? "text-brand" : "text-emerald-600")}
          />
          {whatsapp ? "WhatsApp" : outbound ? "Outbound" : "Inbound"}
        </span>
      </TableCell>
      <TableCell>
        <Link
          to={`/leads/${call.lead}`}
          className="font-semibold hover:underline"
          onClick={(e) => e.stopPropagation()}
        >
          {call.lead_name || "—"}
        </Link>
        <p className="text-muted-foreground font-mono text-xs">
          {call.lead_reference_number || "—"}
        </p>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {call.phone_number ? formatPhone(call.phone_number) : "—"}
      </TableCell>
      <TableCell className="whitespace-nowrap">{call.created_by_name ?? "—"}</TableCell>
      <TableCell className="whitespace-nowrap tabular-nums">
        {call.duration_formatted ?? mmss(call.duration_seconds ?? 0)}
      </TableCell>
      <TableCell>
        {call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}
      </TableCell>
      <TableCell className="pr-6 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
        {call.recording_url ? (
          <a
            href={call.recording_url}
            target="_blank"
            rel="noreferrer"
            className="text-brand inline-flex items-center gap-1 hover:underline"
          >
            <PlayCircle className="size-4" />
            Play
          </a>
        ) : call.recording ? (
          <CallRecordingPlayer
            leadId={call.lead}
            callId={call.id}
            seconds={call.recording.duration_seconds}
          />
        ) : (
          "—"
        )}
      </TableCell>
    </TableRow>
  );
}

function Pager({
  page,
  count,
  onPage,
}: {
  page: number;
  count: number;
  onPage: (next: number) => void;
}) {
  if (count === 0) return null;
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const start = (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(page * PAGE_SIZE, count);
  return (
    <div className="bg-muted/50 flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 sm:px-6">
      <span className="text-muted-foreground text-sm">
        Showing {start}–{end} of {count}
      </span>
      <div className="flex items-center gap-2">
        <Button
          aria-keyshortcuts="["
          aria-label="Previous page"
          variant="ghost"
          size="icon"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft />
        </Button>
        <span className="text-muted-foreground text-sm">
          {page} / {totalPages}
        </span>
        <Button
          aria-keyshortcuts="]"
          aria-label="Next page"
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

export default function CallsPage() {
  const users = useUsers(1, 100, "", true);
  const branchesQ = useCallBranches();
  const { can } = useRole();
  const statusesQ = useLeadStatuses();
  const [adding, setAdding] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [selectedCall, setSelectedCall] = useState<ApiCall | null>(null);

  const [params, setParams] = useSearchParams();

  // Filter, sort and page state live in the URL, so a reload or shared link keeps them.
  const q = params.get("q") ?? "";
  const direction = params.get("direction") ?? "all";
  const outcome = params.get("outcome") ?? "all";
  const by = params.get("by") ?? "all";
  const branch = params.get("branch") ?? "all";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const rawSort = params.get("sort") ?? "";
  const sortParam: string = [
    "call_timestamp",
    "-call_timestamp",
    "duration_seconds",
    "-duration_seconds",
  ].includes(rawSort)
    ? rawSort
    : "-call_timestamp";
  const sortField = sortParam.replace("-", "") as SortField;
  const sortDesc = sortParam.startsWith("-");
  const page = Math.max(1, Number(params.get("page") ?? "1") || 1);

  /** Change one or more params and go back to page 1. */
  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v == null || v === "") next.delete(k);
            else next.set(k, v);
          }
          next.delete("page");
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const setPage = useCallback(
    (next: number) => {
      setParams(
        (prev) => {
          const nextParams = new URLSearchParams(prev);
          if (next <= 1) nextParams.delete("page");
          else nextParams.set("page", String(next));
          return nextParams;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // Search box: keep typing local, put the debounced text in the URL.
  const [searchText, setSearchText] = useState(q);
  useEffect(() => {
    setSearchText(q);
  }, [q]);
  const debouncedSearch = useDebouncedValue(searchText.trim(), 300);
  useEffect(() => {
    if (debouncedSearch !== q) updateParams({ q: debouncedSearch || null });
  }, [debouncedSearch, q, updateParams]);

  const filters: CallsFilters = useMemo(
    () => ({
      search: q || undefined,
      direction: direction === "all" ? undefined : (direction as CallsFilters["direction"]),
      outcome: outcome === "all" ? undefined : outcome,
      created_by: by === "all" ? undefined : Number(by),
      branch_id: branch === "all" ? undefined : Number(branch),
      call_timestamp__gte: from ? `${from}T00:00:00${NEPAL_OFFSET}` : undefined,
      call_timestamp__lte: to ? `${to}T23:59:59${NEPAL_OFFSET}` : undefined,
    }),
    [q, direction, outcome, by, branch, from, to],
  );

  const listParams: CallsParams = useMemo(
    () => ({ ...filters, page, page_size: PAGE_SIZE, ordering: sortParam }),
    [filters, page, sortParam],
  );

  const list = useCalls(listParams);
  const summary = useCallSummary(filters);
  const s = summary.data;
  const rows = list.data?.results ?? [];
  const count = list.data?.count ?? 0;

  const today = nepalToday();
  const presets = [
    { key: "today", label: "Today", from: today, to: today },
    { key: "7d", label: "Last 7 days", from: addDays(today, -6), to: today },
    { key: "month", label: "This month", from: `${today.slice(0, 8)}01`, to: today },
  ] as const;
  const activePreset = presets.find((p) => p.from === from && p.to === to)?.key ?? null;
  const isCustom = Boolean(from || to) && activePreset == null;

  const hasFilters =
    Boolean(q) ||
    direction !== "all" ||
    outcome !== "all" ||
    by !== "all" ||
    branch !== "all" ||
    Boolean(from) ||
    Boolean(to);

  function clearFilters() {
    setParams(new URLSearchParams(), { replace: true });
    setSearchText("");
    setCustomOpen(false);
  }

  function pickPreset(preset: { from: string; to: string }) {
    setCustomOpen(false);
    updateParams({ from: preset.from, to: preset.to });
  }

  function toggleSort(field: SortField) {
    const next = field === sortField ? (sortDesc ? field : `-${field}`) : `-${field}`;
    updateParams({ sort: next });
  }

  async function handleExport() {
    try {
      setExporting(true);
      await callsService.export(filters);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not export calls"));
    } finally {
      setExporting(false);
    }
  }

  const byDay = (s?.by_day ?? [])
    .filter((d): d is { date: string; calls: number; seconds: number } => !!d.date)
    .map((d) => ({ date: d.date, value: d.calls }));
  const topCallers = (s?.by_user ?? []).slice(0, 10).map((u) => ({
    label: u.name || "Unknown",
    value: u.calls,
    share: s?.total_calls ? Math.round((u.calls / s.total_calls) * 100) : 0,
  }));

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Calls</h1>
          <p className="font-general-sans text-muted-foreground mt-1 leading-5">
            Call log across all leads.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={handleExport} loading={exporting}>
            <Download />
            Export CSV
          </Button>
          {can("leads.log_activity") && (
            <Button aria-keyshortcuts="N" variant="brand" onClick={() => setAdding(true)}>
              <Plus /> Add call
            </Button>
          )}
        </div>
      </div>

      <LogCallDialog open={adding} onClose={() => setAdding(false)} pickLead />
      <CallDetailSheet call={selectedCall} onClose={() => setSelectedCall(null)} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label="Total calls"
          value={s?.total_calls ?? 0}
          sub={s ? `${s.outbound} outbound · ${s.inbound} inbound` : undefined}
          loading={summary.isLoading}
        />
        <Kpi
          label="Talk time"
          value={talkTime(s?.total_seconds ?? 0)}
          loading={summary.isLoading}
        />
        <Kpi
          label="Average duration"
          value={s && s.total_calls > 0 ? formatDuration(s.avg_seconds) : "0 sec"}
          loading={summary.isLoading}
        />
        <Kpi
          label="Connect rate"
          value={s ? pct(s.connect_rate) : "0%"}
          sub={s ? `${s.connected_calls} of ${s.total_calls} connected` : undefined}
          loading={summary.isLoading}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Calls per day</CardTitle>
            <CardDescription>Number of calls by day (Nepal time).</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.isLoading ? (
              <Skeleton className="h-44 w-full" />
            ) : (
              <DailyBarChart data={byDay} unit={["call", "calls"]} emptyText="No calls in this period." />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top callers</CardTitle>
            <CardDescription>Top 10 people by number of calls.</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-8 w-full" />
                ))}
              </div>
            ) : topCallers.length === 0 ? (
              <p className="text-muted-foreground py-8 text-center text-sm">No calls in this period.</p>
            ) : (
              <MeterList rows={topCallers} />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="space-y-3 border-b p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[14rem] flex-1">
              <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
              <Input
                placeholder="Search lead, phone, caller or notes…"
                className="pl-9"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
            </div>
            <Select value={direction} onValueChange={(v) => updateParams({ direction: v === "all" ? null : v })}>
              <SelectTrigger className="w-36" aria-label="Direction">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All directions</SelectItem>
                <SelectItem value="outbound">Outbound</SelectItem>
                <SelectItem value="inbound">Inbound</SelectItem>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
              </SelectContent>
            </Select>
            <Select value={outcome} onValueChange={(v) => updateParams({ outcome: v === "all" ? null : v })}>
              <SelectTrigger className="w-44" aria-label="Outcome">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All outcomes</SelectItem>
                {(statusesQ.data?.results ?? []).map((st) => (
                  <SelectItem key={st.id} value={st.name}>
                    {st.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {(users.data?.results.length ?? 0) > 0 && (
              <Select value={by} onValueChange={(v) => updateParams({ by: v === "all" ? null : v })}>
                <SelectTrigger className="w-44" aria-label="Logged by">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Everyone</SelectItem>
                  {users.data?.results.map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>
                      {u.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {(branchesQ.data?.length ?? 0) > 0 && (
              <Select value={branch} onValueChange={(v) => updateParams({ branch: v === "all" ? null : v })}>
                <SelectTrigger className="w-44" aria-label="Branch">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All branches</SelectItem>
                  {branchesQ.data?.map((b) => (
                    <SelectItem key={b.id} value={String(b.id)}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <RotateCcw />
                Clear filters
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Date range">
              {presets.map((p) => (
                <Chip key={p.key} active={activePreset === p.key} onClick={() => pickPreset(p)}>
                  {p.label}
                </Chip>
              ))}
              <Chip
                active={customOpen || isCustom}
                onClick={() => setCustomOpen((v) => !v)}
              >
                Custom
              </Chip>
            </div>
            {(customOpen || isCustom) && (
              <DateRange
                className="flex-wrap"
                from={from}
                to={to}
                onFromChange={(v) => updateParams({ from: v || null })}
                onToChange={(v) => updateParams({ to: v || null })}
              />
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-6">
                  <SortButton
                    label="When"
                    field="call_timestamp"
                    sortField={sortField}
                    sortDesc={sortDesc}
                    onSort={toggleSort}
                  />
                </TableHead>
                <TableHead>Direction</TableHead>
                <TableHead>Lead</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Logged by</TableHead>
                <TableHead>
                  <SortButton
                    label="Duration"
                    field="duration_seconds"
                    sortField={sortField}
                    sortDesc={sortDesc}
                    onSort={toggleSort}
                  />
                </TableHead>
                <TableHead>Outcome</TableHead>
                <TableHead className="pr-6">Recording</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={COLS} className="pl-6">
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {list.isError && (
                <TableRow>
                  <TableCell colSpan={COLS} className="py-10 text-center">
                    <p className="text-muted-foreground text-sm">
                      {apiErrorMessage(list.error, "Could not load calls.")}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={() => void list.refetch()}
                    >
                      Retry
                    </Button>
                  </TableCell>
                </TableRow>
              )}
              {!list.isLoading && !list.isError && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={COLS} className="text-muted-foreground py-10 text-center">
                    {hasFilters ? "No calls match these filters." : "No calls yet."}
                  </TableCell>
                </TableRow>
              )}
              {!list.isError &&
                rows.map((c) => <CallRow key={c.id} call={c} onOpen={setSelectedCall} />)}
            </TableBody>
          </Table>
        </div>
        <Pager page={page} count={count} onPage={setPage} />
      </div>
    </div>
  );
}
