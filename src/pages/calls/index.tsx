
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  PhoneIncoming,
  MessageCircle,
  PhoneOutgoing,
  PlayCircle,
  Plus,
  Search,
} from "lucide-react";

import { callsService } from "@/services/calls.service";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { DateRange } from "@/components/date-range";
import { DailyBarChart, MeterList } from "@/components/charts";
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
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import { useCalls, useCallsSummary } from "@/hooks/use-calls";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { useUsers } from "@/hooks/use-users";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import { formatDateTime, formatDue, formatDuration, formatPhone } from "@/lib/leads-format";
import { saveBlob } from "@/lib/download";
import { cn } from "@/lib/utils";
import type { ApiCall, CallsFilters } from "@/types/calls-api";

const PAGE_SIZE = 20;
const COLS = 8;

type SortOption = "newest" | "oldest" | "shortest" | "longest";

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

function CallRow({
  call,
  onSelect,
}: {
  call: ApiCall;
  onSelect: (call: ApiCall) => void;
}) {
  const outbound = call.direction === "outbound";
  const whatsapp = call.direction === "whatsapp";
  const DirectionIcon = whatsapp ? MessageCircle : outbound ? PhoneOutgoing : PhoneIncoming;

  return (
    <TableRow
      className="cursor-pointer"
      tabIndex={0}
      onClick={() => onSelect(call)}
      onKeyDown={(event) => {
        if (
          event.target === event.currentTarget &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault();
          onSelect(call);
        }
      }}
    >
      <TableCell className="pl-6 whitespace-nowrap">
        {formatDateTime(call.call_timestamp)}
      </TableCell>
      <TableCell>
        <Link
          to={`/leads/${call.lead}`}
          className="font-semibold hover:underline"
          onClick={(event) => event.stopPropagation()}
        >
          {call.lead_name}
        </Link>
        <p className="text-muted-foreground text-xs">
          {call.lead_reference_number && (
            <span className="font-mono">{call.lead_reference_number}</span>
          )}
          {call.lead_reference_number && call.phone_number ? " · " : ""}
          {call.phone_number ? formatPhone(call.phone_number) : ""}
        </p>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <span className="inline-flex items-center gap-1.5">
          <DirectionIcon
            className={cn("size-4", outbound ? "text-brand" : "text-emerald-600")}
          />
          {whatsapp ? "WhatsApp" : outbound ? "Outbound" : "Inbound"}
        </span>
      </TableCell>
      <TableCell className="whitespace-nowrap tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          {formatDuration(call.duration_seconds)}
          {call.recording && (
            <span onClick={(event) => event.stopPropagation()}>
              <CallRecordingPlayer
                leadId={call.lead}
                callId={call.id}
                seconds={call.recording.duration_seconds}
              />
            </span>
          )}
          {call.recording_url && (
            <a
              href={call.recording_url}
              target="_blank"
              rel="noreferrer"
              aria-label="Recording"
              title="Recording"
              onClick={(event) => event.stopPropagation()}
              className="text-muted-foreground hover:text-foreground"
            >
              <PlayCircle className="size-4" />
            </a>
          )}
        </span>
      </TableCell>
      <TableCell>
        {call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {call.created_by_name ?? "—"}
      </TableCell>
      <TableCell className="text-muted-foreground max-w-[16rem]">
        {call.notes ? (
          <span className="line-clamp-2" title={call.notes}>
            {call.notes}
          </span>
        ) : (
          "—"
        )}
      </TableCell>
      <TableCell className="text-muted-foreground max-w-[14rem] pr-6">
        {call.next_followup_at || call.next_action ? (
          <>
            {call.next_followup_at && (
              <p className="text-foreground whitespace-nowrap">
                {formatDue(call.next_followup_at)}
              </p>
            )}
            {call.next_action && (
              <p className="line-clamp-2 text-xs" title={call.next_action}>
                {call.next_action}
              </p>
            )}
          </>
        ) : (
          "—"
        )}
      </TableCell>
    </TableRow>
  );
}

function CallDetails({ call }: { call: ApiCall }) {
  const outbound = call.direction === "outbound";
  const whatsapp = call.direction === "whatsapp";
  const DirectionIcon = whatsapp ? MessageCircle : outbound ? PhoneOutgoing : PhoneIncoming;

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <div className="bg-muted flex size-11 shrink-0 items-center justify-center rounded-lg">
          <DirectionIcon className="size-5" />
        </div>
        <div className="min-w-0">
          <p className="font-semibold">
            {whatsapp ? "WhatsApp call" : outbound ? "Outbound call" : "Inbound call"}
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            {formatDateTime(call.call_timestamp)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-muted/50 rounded-lg p-3">
          <p className="text-muted-foreground text-xs">Duration</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">
            {formatDuration(call.duration_seconds)}
          </p>
        </div>
        <div className="bg-muted/50 rounded-lg p-3">
          <p className="text-muted-foreground text-xs">Outcome</p>
          <div className="mt-2">
            {call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}
          </div>
        </div>
      </div>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold">Lead information</h3>
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs">Lead</p>
          <Link
            to={`/leads/${call.lead}`}
            className="text-brand font-medium hover:underline"
          >
            {call.lead_name}
          </Link>
        </div>
        {call.lead_reference_number && (
          <div className="space-y-1">
            <p className="text-muted-foreground text-xs">Reference</p>
            <p className="text-sm font-mono">{call.lead_reference_number}</p>
          </div>
        )}
        {call.phone_number && (
          <div className="space-y-1">
            <p className="text-muted-foreground text-xs">Phone number</p>
            <p className="text-sm">{formatPhone(call.phone_number)}</p>
          </div>
        )}
        {call.caller && (
          <div className="space-y-1">
            <p className="text-muted-foreground text-xs">Caller</p>
            <p className="text-sm">{call.caller}</p>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold">Call information</h3>
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs">Logged by</p>
          <p className="text-sm">{call.created_by_name ?? "—"}</p>
        </div>
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs">Created at</p>
          <p className="text-sm">{formatDateTime(call.created_at)}</p>
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Notes</h3>
        <div className="bg-muted/50 min-h-16 rounded-lg p-3 text-sm whitespace-pre-wrap">
          {call.notes || <span className="text-muted-foreground">No notes added.</span>}
        </div>
      </section>

      {(call.next_followup_at || call.next_action) && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Next follow-up</h3>
          {call.next_followup_at && (
            <div className="space-y-1">
              <p className="text-muted-foreground text-xs">Scheduled for</p>
              <p className="text-sm">{formatDue(call.next_followup_at)}</p>
            </div>
          )}
          {call.next_action && (
            <div className="space-y-1">
              <p className="text-muted-foreground text-xs">Next action</p>
              <p className="text-sm whitespace-pre-wrap">{call.next_action}</p>
            </div>
          )}
        </section>
      )}

      {(call.recording || call.recording_url) && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Call recording</h3>
          {call.recording && (
            <CallRecordingPlayer
              leadId={call.lead}
              callId={call.id}
              seconds={call.recording.duration_seconds}
            />
          )}
          {!call.recording && call.recording_url && (
            <a
              href={call.recording_url}
              target="_blank"
              rel="noreferrer"
              className="text-brand inline-flex items-center gap-2 text-sm hover:underline"
            >
              <PlayCircle className="size-4" />
              Open recording
            </a>
          )}
        </section>
      )}
    </div>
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
  if (count <= PAGE_SIZE) return null;
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <div className="bg-muted/50 flex items-center justify-between border-t px-6 py-3">
      <span className="text-muted-foreground text-sm">
        Showing {shown} of {count} calls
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
  const { can } = useRole();
  const [adding, setAdding] = useState(false);
  const [selectedCall, setSelectedCall] = useState<ApiCall | null>(null);

  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [direction, setDirection] = useState("all");
  const [outcome, setOutcome] = useState("all");
  const statusesQ = useLeadStatuses();
  const [by, setBy] = useState("all");
  const [page, setPage] = useState(1);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  const [sortOption, setSortOption] = useState<SortOption>("newest");

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const filters: CallsFilters = useMemo(
    () => ({
      search: debounced || undefined,
      date_from: from || undefined,
      date_to: to || undefined,
      direction: direction === "all" ? undefined : (direction as CallsFilters["direction"]),
      outcome: outcome === "all" ? undefined : outcome,
      created_by: by === "all" ? undefined : Number(by),
    }),
    [debounced, from, to, direction, outcome, by],
  );

  useEffect(() => setPage(1), [filters]);

  const ordering =
    sortOption === "newest"
      ? "-call_timestamp"
      : sortOption === "oldest"
        ? "call_timestamp"
        : sortOption === "shortest"
          ? "duration_seconds"
          : "-duration_seconds";

  const list = useCalls({
    ...filters,
    ordering,
    page,
    page_size: PAGE_SIZE,
  });

  const summary = useCallsSummary(filters);
  const s = summary.data;
  const rows = list.data?.results ?? [];
  const count = list.data?.count ?? 0;

  const handleExport = async () => {
    setIsExporting(true);
    setExportError("");

    try {
      const blob = await callsService.export(filters);

      const today = new Date();
      const date = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0"),
      ].join("-");

      saveBlob(blob, `calls-${date}.csv`);
    } catch {
      setExportError("Unable to export calls. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  const dailyData = useMemo(
    () =>
      (s?.by_day ?? []).map((item) => ({
        date: item.date,
        value: item.calls,
      })),
    [s?.by_day],
  );

  const callerRows = useMemo(() => {
    const callers = (s?.by_user ?? []).slice(0, 10);
    return callers.map((caller) => ({
      label: caller.name || "Unknown",
      value: caller.calls,
      share: s?.total_calls
        ? Math.round((caller.calls / s.total_calls) * 100)
        : 0,
    }));
  }, [s?.by_user, s?.total_calls]);

  return (
    <Sheet
      open={selectedCall !== null}
      onOpenChange={(open) => {
        if (!open) setSelectedCall(null);
      }}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">
              Calls
            </h1>
          </div>
          {can("leads.log_activity") && (
            <Button
              aria-keyshortcuts="N"
              variant="brand"
              onClick={() => setAdding(true)}
            >
              <Plus /> Add call
            </Button>
          )}
        </div>

        <LogCallDialog open={adding} onClose={() => setAdding(false)} pickLead />

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi
            label="Total calls"
            value={s?.total_calls}
            sub={s && `${s.outbound} outbound · ${s.inbound} inbound`}
            loading={summary.isLoading}
          />
          <Kpi
            label="Talk time"
            value={talkTime(s?.total_seconds)}
            loading={summary.isLoading}
          />
          <Kpi
            label="Average duration"
            value={s?.avg_seconds ? formatDuration(s.avg_seconds) : "—"}
            loading={summary.isLoading}
          />
          <Kpi
            label="Connect rate"
            value={s ? `${s.connect_rate}%` : "0%"}
            sub={s && `${s.connected_calls} connected calls`}
            loading={summary.isLoading}
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardDescription className="text-sm font-medium text-foreground">
                Daily calls
              </CardDescription>
            </CardHeader>
            <CardContent>
              {summary.isLoading ? (
                <Skeleton className="h-48 w-full" />
              ) : (
                <DailyBarChart
                  data={dailyData}
                  unit={["call", "calls"]}
                  emptyText="No calls found for this period."
                />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardDescription className="text-sm font-medium text-foreground">
                Top 10 callers
              </CardDescription>
            </CardHeader>
            <CardContent>
              {summary.isLoading ? (
                <div className="space-y-4">
                  {Array.from({ length: 5 }).map((_, index) => (
                    <Skeleton key={index} className="h-6 w-full" />
                  ))}
                </div>
              ) : callerRows.length > 0 ? (
                <MeterList rows={callerRows} />
              ) : (
                <p className="text-muted-foreground py-8 text-center text-sm">
                  No caller data available.
                </p>
              )}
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
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <DateRange
              from={from}
              to={to}
              onFromChange={setFrom}
              onToChange={setTo}
            />
            <Select value={direction} onValueChange={setDirection}>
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
            <Select value={outcome} onValueChange={setOutcome}>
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
            {(users.data?.results.length ?? 0) > 0 && (
              <Select value={by} onValueChange={setBy}>
                <SelectTrigger className="w-44">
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

            <Select
              value={sortOption}
              onValueChange={(value) => {
                setPage(1);
                setSortOption(value as SortOption);
              }}
            >
              <SelectTrigger className="w-44">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest first</SelectItem>
                <SelectItem value="oldest">Oldest first</SelectItem>
                <SelectItem value="shortest">Shortest duration</SelectItem>
                <SelectItem value="longest">Longest duration</SelectItem>
              </SelectContent>
            </Select>

            <Button
              variant="outline"
              disabled={isExporting}
              onClick={handleExport}
            >
              {isExporting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Download className="size-4" />
              )}
              {isExporting ? "Exporting..." : "Export CSV"}
            </Button>
          </div>

          {exportError && (
            <p className="px-4 py-2 text-sm text-red-600" role="alert">
              {exportError}
            </p>
          )}

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">When</TableHead>
                  <TableHead>Lead</TableHead>
                  <TableHead>Direction</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Outcome</TableHead>
                  <TableHead>By</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead className="pr-6">Next follow-up</TableHead>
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
                    <TableCell
                      colSpan={COLS}
                      className="text-muted-foreground py-10 text-center"
                    >
                      No calls.
                    </TableCell>
                  </TableRow>
                )}
                {rows.map((call) => (
                  <CallRow
                    key={call.id}
                    call={call}
                    onSelect={setSelectedCall}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
          <Pager
            page={page}
            count={count}
            shown={rows.length}
            onPage={setPage}
          />
        </div>
      </div>

      <SheetContent>
        {selectedCall && (
          <>
            <SheetHeader>
              <SheetTitle>Call details</SheetTitle>
              <SheetDescription>
                Details of this logged call.
              </SheetDescription>
            </SheetHeader>
            <SheetBody>
              <CallDetails call={selectedCall} />
            </SheetBody>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
