import {
  ChevronLeft,
  ChevronRight,
  PhoneIncoming,
  MessageCircle,
  PhoneOutgoing,
  PlayCircle,
  Plus,
  Search,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DailyBarChart, MeterList } from "@/components/charts";
import { useRole } from "@/context/role";
import { useCalls, useCallsSummary } from "@/hooks/use-calls";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { LogCallDialog } from "@/pages/leads/components/log-call-dialog";
import { callsService } from "@/services/calls.service";
import { useUsers } from "@/hooks/use-users";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import { formatDateTime, formatDue, formatDuration, formatPhone } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import type { ApiCall, CallsFilters } from "@/types/calls-api";

const PAGE_SIZE = 20;
const COLS = 8;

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
      className="cursor-pointer hover:bg-muted/50"
      onClick={() => onSelect(call)}
    >
      <TableCell className="pl-6 whitespace-nowrap">{formatDateTime(call.call_timestamp)}</TableCell>
      <TableCell>
        <Link to={`/leads/${call.lead}`} className="font-semibold hover:underline">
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
        </span>
      </TableCell>
      <TableCell>
        {call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}
      </TableCell>
      <TableCell className="whitespace-nowrap">{call.created_by_name ?? "—"}</TableCell>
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
              <p className="text-foreground whitespace-nowrap">{formatDue(call.next_followup_at)}</p>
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
  const users = useUsers(1, 100, "", true);
  const { can } = useRole();
  const [adding, setAdding] = useState(false);

  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [direction, setDirection] = useState("all");
  const [outcome, setOutcome] = useState("all");
  const statusesQ = useLeadStatuses();
  const [by, setBy] = useState("all");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [selectedCall, setSelectedCall] = useState<ApiCall | null>(null);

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

  // Any filter change goes back to the first page.
  useEffect(() => setPage(1), [filters]);

  const list = useCalls({ ...filters, page, page_size: PAGE_SIZE });
  const summary = useCallsSummary(filters);
  const s = summary.data;
  const rows = list.data?.results ?? [];
  const count = list.data?.count ?? 0;
  const handleExport = async () => {
  setExporting(true);
  try {
    await callsService.exportCalls(filters);
  } catch (error) {
    console.error("Failed to export calls:", error);
  } finally {
    setExporting(false);
  }
};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
      <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Calls</h1>
        </div>
        <Button onClick={handleExport} disabled={exporting}>
          {exporting ? "Exporting..." : "Export CSV"}
        </Button>
        {can("leads.log_activity") && (
          <Button aria-keyshortcuts="N" variant="brand" onClick={() => setAdding(true)}>
            <Plus /> Add call
          </Button>
        )}
      </div>

      <LogCallDialog open={adding} onClose={() => setAdding(false)} pickLead />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi
          label="Calls"
          value={s?.calls}
          sub={s && `${s.outbound} outbound · ${s.inbound} inbound`}
          loading={summary.isLoading}
        />
        <Kpi label="Leads called" value={s?.leads} loading={summary.isLoading} />
        <Kpi label="Talk time" value={talkTime(s?.talk_seconds)} loading={summary.isLoading} />
        <Kpi
          label="Average call"
          value={s?.average_seconds ? formatDuration(s.average_seconds) : "—"}
          loading={summary.isLoading}
        />
      <Kpi
          label="Connect rate"
          value={s ? `${s.connect_rate}%` : "—"}
          sub={s ? `${s.connected} connected calls` : undefined}
          loading={summary.isLoading}
        />
        </div>

  <div className="grid gap-4 lg:grid-cols-2">
    <Card>
      <CardHeader>
        <CardDescription>Daily call activity</CardDescription>
      </CardHeader>
      <CardContent>
        <DailyBarChart
          data={(s?.daily_calls ?? []).map((item) => ({
            date: item.day,
            value: item.count,
          }))}
          unit={["call", "calls"]}
          emptyText="No calls recorded yet"
        />
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardDescription>Top 10 callers</CardDescription>
      </CardHeader>
      <CardContent>
        <MeterList
          rows={(s?.top_callers ?? []).map((item) => ({
            label: item.caller || "Unknown",
            value: item.call_count,
            share:
              s?.top_callers?.[0]?.call_count
                ? (item.call_count / s.top_callers[0].call_count) * 100
                : 0,
          }))}
        />
        {(!s?.top_callers || s.top_callers.length === 0) && (
          <p className="text-muted-foreground text-sm">
            No caller data available yet.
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
          <DateRange from={from} to={to} onFromChange={setFrom} onToChange={setTo} />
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
        </div>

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
                  <TableCell colSpan={COLS} className="text-muted-foreground py-10 text-center">
                    No calls.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((c) => (
          <CallRow
  key={c.id}
  call={c}
  onSelect={setSelectedCall}
/>              ))}
            </TableBody>
          </Table>
        </div>
        <Pager page={page} count={count} shown={rows.length} onPage={setPage} />
      </div>

      <Sheet
        open={selectedCall !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedCall(null);
        }}
      >
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Call details</SheetTitle>
          </SheetHeader>

          {selectedCall && (
            <SheetBody>
              <p><strong>Lead:</strong> {selectedCall.lead_name}</p>
              <p><strong>Reference:</strong> {selectedCall.lead_reference_number || "—"}</p>
              <p><strong>Phone:</strong> {selectedCall.phone_number || "—"}</p>
              <p><strong>Direction:</strong> {selectedCall.direction}</p>
              <p><strong>Date:</strong> {formatDateTime(selectedCall.call_timestamp)}</p>
              <p><strong>Duration:</strong> {formatDuration(selectedCall.duration_seconds)}</p>
              <p><strong>Outcome:</strong> {selectedCall.outcome || "—"}</p>
              <p><strong>Logged by:</strong> {selectedCall.created_by_name || "—"}</p>
              <p><strong>Notes:</strong> {selectedCall.notes || "—"}</p>
            </SheetBody>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
