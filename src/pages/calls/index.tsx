import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  Download,
  ChevronRight,
  PhoneIncoming,
  MessageCircle,
  PhoneOutgoing,
  PlayCircle,
  Plus,
  Search,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Link, useSearchParams } from "react-router-dom";
import { DailyBarChart, MeterList } from "@/components/charts";
import { DateRange } from "@/components/date-range";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { LogCallDialog } from "@/pages/leads/components/log-call-dialog";
import { useCallBranches, useCallLoggers, useCalls, useCallsSummary, useExportCalls } from "@/hooks/use-calls";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import { formatDateTime, formatDuration, formatPhone } from "@/lib/leads-format";
import { apiErrorMessage } from "@/lib/api";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import type { ApiCall, CallsFilters } from "@/types/calls-api";

const PAGE_SIZE = 20;
const COLS = 8;

const NEPAL_DATE = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kathmandu" });

function presetDates(preset: string) {
  const today = NEPAL_DATE.format(new Date());
  if (preset === "today") return [today, today];
  if (preset === "month") return [today.slice(0, 8) + "01", today];
  if (preset === "week") {
    const start = new Date(today + "T00:00:00Z");
    start.setUTCDate(start.getUTCDate() - 6);
    return [start.toISOString().slice(0, 10), today];
  }
  return ["", ""];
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

function CallRecording({ call }: { call: ApiCall }) {
  return (
    <>
    {call.recording && (
      <CallRecordingPlayer leadId={call.lead} callId={call.id} seconds={call.recording.duration_seconds} />
    )}
    {call.recording_url && (
      <a
        href={call.recording_url}
        target="_blank"
        rel="noreferrer"
        aria-label="Recording"
        title="Recording"
        className="text-muted-foreground hover:text-foreground"
      >
        <PlayCircle className="size-4" />
      </a>
    )}
    </>
  );
}

const detailTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "Asia/Kathmandu",
});

function CallDetails({ call }: { call: ApiCall }) {
  const fields = [
    ["When (NPT)", detailTime.format(new Date(call.call_timestamp))],
    ["Direction", call.direction],
    ["Lead", call.lead_name],
    ["Phone", call.phone_number],
    ["Caller", call.caller],
    ["Logged by", call.created_by_name],
    ["Duration", call.duration_formatted],
    ["Outcome", call.outcome],
    ["Notes", call.notes],
    ["Next action", call.next_action],
    ["Next follow-up (NPT)", call.next_followup_at ? detailTime.format(new Date(call.next_followup_at)) : null],
  ];
  return (
    <>
      <SheetHeader><SheetTitle>Call details</SheetTitle></SheetHeader>
      <SheetBody>
        <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-3">
          {fields.map(([label, value]) => (
            <div className="contents" key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 whitespace-pre-wrap break-words">{value || "—"}</dd>
            </div>
          ))}
          <dt className="text-muted-foreground">Recording</dt>
          <dd>{call.recording || call.recording_url ? <CallRecording call={call} /> : "—"}</dd>
        </dl>
      </SheetBody>
    </>
  );
}

function CallRow({ call, onDetails }: { call: ApiCall; onDetails: (row: HTMLTableRowElement) => void }) {
  const outbound = call.direction === "outbound";
  const whatsapp = call.direction === "whatsapp";
  const DirectionIcon = whatsapp ? MessageCircle : outbound ? PhoneOutgoing : PhoneIncoming;
  return (
    <TableRow
      tabIndex={0}
      className="cursor-pointer focus-visible:outline focus-visible:outline-ring"
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("a, button, audio, input")) return;
        onDetails(event.currentTarget);
      }}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onDetails(event.currentTarget);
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
        <Link to={`/leads/${call.lead}`} className="font-semibold hover:underline">
          {call.lead_name}
        </Link>
        <p className="text-muted-foreground text-xs">
          {call.lead_reference_number && (
            <span className="font-mono">{call.lead_reference_number}</span>
          )}
        </p>
      </TableCell>
      <TableCell className="whitespace-nowrap">{call.phone_number ? formatPhone(call.phone_number) : "—"}</TableCell>
      <TableCell className="whitespace-nowrap">{call.created_by_name ?? "—"}</TableCell>
      <TableCell className="whitespace-nowrap tabular-nums">{call.duration_formatted}</TableCell>
      <TableCell>
        {call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}
      </TableCell>
      <TableCell className="pr-6">
        <span className="inline-flex items-center gap-1.5">
          <CallRecording call={call} />
        </span>
      </TableCell>
    </TableRow>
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
  if (!shown) return null;
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  return (
    <div className="bg-muted/50 flex items-center justify-between border-t px-6 py-3">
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

export default function CallsPage() {
  const loggers = useCallLoggers();
  const { can } = useRole();
  const [adding, setAdding] = useState(false);
  const [selectedCall, setSelectedCall] = useState<ApiCall | null>(null);
  const activeRow = useRef<HTMLTableRowElement | null>(null);

  const { user } = useAuth();
  const staff = Boolean(user?.is_staff);
  const branches = useCallBranches(staff);
  const [params, setParams] = useSearchParams();
  const search = params.get("search") ?? "";
  const debounced = useDebouncedValue(search.trim());
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const preset = params.get("range") ?? (from || to ? "custom" : "all");
  const direction = params.get("direction") ?? "all";
  const outcome = params.get("outcome") ?? "all";
  const by = params.get("logged_by") ?? "all";
  const branch = staff ? params.get("branch") ?? "all" : "all";
  const statusesQ = useLeadStatuses();
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const requestedSort = params.get("sort") ?? "";
  const order = ["call_timestamp", "-call_timestamp", "duration_seconds", "-duration_seconds"].includes(requestedSort)
    ? requestedSort
    : "-call_timestamp";

  function update(changes: Record<string, string>, resetPage = true, replace = false) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (resetPage) next.delete("page");
      for (const [key, value] of Object.entries(changes)) {
        if (value && value !== "all") next.set(key, value);
        else next.delete(key);
      }
      return next;
    }, { replace });
  }

  const filters: CallsFilters = {
    search: debounced || undefined,
    date_from: from || undefined,
    date_to: to || undefined,
    direction: ["inbound", "outbound", "whatsapp"].includes(direction) ? direction as CallsFilters["direction"] : undefined,
    outcome: outcome === "all" ? undefined : outcome,
    created_by: Number(by) || undefined,
    branch_id: Number(branch) || undefined,
  };
  const ordering = order + ",-id";
  const list = useCalls({ ...filters, ordering, page, page_size: PAGE_SIZE });
  const summary = useCallsSummary(filters);
  const exportCsv = useExportCalls();
  const filtersActive = Boolean(search || from || to || direction !== "all" || outcome !== "all" || by !== "all" || branch !== "all");

  function sortHeader(label: string, field: string) {
    const sorted = order.replace("-", "") === field;
    const descending = order.startsWith("-");
    const Icon = descending ? ArrowDown : ArrowUp;
    return (
      <TableHead aria-sort={sorted ? (descending ? "descending" : "ascending") : "none"}>
        <Button variant="ghost" size="sm" onClick={() => update({ sort: order === field ? "-" + field : field })}>
          {label} {sorted && <Icon className="size-4" />}
        </Button>
      </TableHead>
    );
  }
  const s = summary.data;
  const rows = list.data?.results ?? [];
  const count = list.data?.count ?? 0;

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Calls</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" loading={exportCsv.isPending} disabled={search.trim() !== debounced} onClick={() => exportCsv.mutate({ ...filters, ordering }, { onError: (error) => toast.error(apiErrorMessage(error, "Could not export calls")) })}>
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
      <Sheet open={selectedCall !== null} onOpenChange={(open) => { if (!open) setSelectedCall(null); }}>
        <SheetContent aria-describedby={undefined} onCloseAutoFocus={(event) => {
          event.preventDefault();
          activeRow.current?.focus({ preventScroll: true });
        }}>
          {selectedCall && <CallDetails call={selectedCall} />}
        </SheetContent>
      </Sheet>

      {summary.isError && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          Could not load call summary.
          <Button variant="outline" size="sm" onClick={() => void summary.refetch()}>Retry</Button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total calls" value={s?.calls} sub={s && s.inbound + " inbound · " + s.outbound + " outbound"} loading={summary.isLoading} />
        <Kpi label="Talk time" value={s?.total_formatted ?? "00:00:00"} loading={summary.isLoading} />
        <Kpi label="Average duration" value={s?.average_seconds ? formatDuration(s.average_seconds) : "0 sec"} loading={summary.isLoading} />
        <Kpi label="Connect rate" value={new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 }).format(s?.connect_rate ?? 0)} loading={summary.isLoading} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>Calls per day (NPT)</CardHeader>
          <CardContent>
            {summary.isLoading ? <Skeleton className="h-32 w-full" /> : (
              <DailyBarChart data={(s?.by_day ?? []).map((day) => ({ date: day.date, value: day.calls }))} unit={["call", "calls"]} emptyText="No calls in this range." />
            )}
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader>Top callers</CardHeader>
          <CardContent>
            {summary.isLoading ? <Skeleton className="h-32 w-full" /> : s?.by_user?.length ? (
              <MeterList rows={s.by_user.map((entry) => ({ label: entry.name, value: entry.calls, share: Math.round(entry.calls * 100 / s.calls) }))} />
            ) : <p className="text-muted-foreground text-sm">No callers in this range.</p>}
          </CardContent>
        </Card>
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 border-b p-4">
          <div className="relative min-w-[14rem] flex-1">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              placeholder="Search calls…"
              className="pl-9"
              value={search}
              onChange={(e) => update({ search: e.target.value }, true, true)}
            />
          </div>
          <Select value={preset} onValueChange={(range) => {
            const [start, end] = range === "custom" ? [from, to] : presetDates(range);
            update({ range, from: start, to: end });
          }}>
            <SelectTrigger aria-label="Date range" className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All dates</SelectItem>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="week">Last 7 days</SelectItem>
              <SelectItem value="month">This month</SelectItem>
              <SelectItem value="custom">Custom</SelectItem>
            </SelectContent>
          </Select>
          {preset === "custom" && <DateRange className="flex-wrap [&_input]:w-36" from={from} to={to}
            onFromChange={(value) => update({ from: value })}
            onToChange={(value) => update({ to: value })} />}
          <Select value={direction} onValueChange={(value) => update({ direction: value })}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All directions</SelectItem>
              <SelectItem value="outbound">Outbound</SelectItem>
              <SelectItem value="inbound">Inbound</SelectItem>
              <SelectItem value="whatsapp">WhatsApp</SelectItem>
            </SelectContent>
          </Select>
          <Select value={outcome} onValueChange={(value) => update({ outcome: value })}>
            <SelectTrigger className="w-44">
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
          {(
            <Select value={by} onValueChange={(value) => update({ logged_by: value })}>
              <SelectTrigger aria-label="Logged by" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Everyone</SelectItem>
                {loggers.data?.map((u) => (
                  <SelectItem key={u.user_id} value={String(u.user_id)}>
                    {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {staff && (
            <Select value={branch} onValueChange={(value) => update({ branch: value })}>
              <SelectTrigger aria-label="Branch" className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All branches</SelectItem>
                {branches.data?.map((option) => <SelectItem key={option.id} value={String(option.id)}>{option.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Button variant="ghost" onClick={() => setParams({})}>Clear filters</Button>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {sortHeader("When", "call_timestamp")}
                <TableHead>Direction</TableHead>
                <TableHead>Lead</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Logged by</TableHead>
                {sortHeader("Duration", "duration_seconds")}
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
              {list.isError && (
                <TableRow>
                  <TableCell colSpan={COLS} className="py-10 text-center">
                    <div role="alert">Could not load calls. <Button variant="outline" size="sm" onClick={() => void list.refetch()}>Retry</Button></div>
                  </TableCell>
                </TableRow>
              )}
              {!list.isError && !list.isLoading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={COLS} className="text-muted-foreground py-10 text-center">
                    {filtersActive ? "No calls match these filters." : "No calls yet."}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((c) => (
                <CallRow key={c.id} call={c} onDetails={(row) => {
                  activeRow.current = row;
                  setSelectedCall(c);
                }} />
              ))}
            </TableBody>
          </Table>
        </div>
        <Pager page={page} count={count} shown={rows.length} onPage={(next) => update({ page: String(next) }, false)} />
      </div>
    </div>
  );
}
