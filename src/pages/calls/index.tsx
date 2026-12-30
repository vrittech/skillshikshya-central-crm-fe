import {
  ChevronLeft,
  ChevronRight,
  Download,
  ArrowDown,
  ArrowUp,
  LoaderCircle,
  PhoneIncoming,
  MessageCircle,
  PhoneOutgoing,
  PlayCircle,
  Plus,
  Search,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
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
import { CallDetailsSheet } from "./call-details-sheet";
import { callsService } from "@/services/calls.service";
import { useCalls, useCallsSummary } from "@/hooks/use-calls";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { useUsers } from "@/hooks/use-users";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import { formatDuration, formatPhone, nepalToday } from "@/lib/leads-format";
import { formatCallDate } from "./format-call-date";
import { useDebouncedValue } from "@/lib/use-debounced-value";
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

function CallRow({ call, onDetails }: { call: ApiCall; onDetails: () => void }) {
  const DirectionIcon = call.direction === "whatsapp" ? MessageCircle : call.direction === "outbound" ? PhoneOutgoing : PhoneIncoming;
  return (
    <TableRow className="cursor-pointer" onClick={(event) => {
      if (!(event.target as HTMLElement).closest("a, button, audio")) onDetails();
    }}>
      <TableCell className="pl-6 whitespace-nowrap">
        <Button variant="ghost" size="sm" className="px-0" onClick={onDetails}>{formatCallDate(call.call_timestamp)}</Button>
      </TableCell>
      <TableCell><span className="inline-flex items-center gap-1.5 capitalize"><DirectionIcon className="size-4" />{call.direction}</span></TableCell>
      <TableCell>
        <Link to={`/leads/${call.lead}`} className="font-semibold hover:underline">{call.lead_name}</Link>
        <p className="text-muted-foreground text-xs">{call.lead_reference_number ?? "—"}</p>
      </TableCell>
      <TableCell className="whitespace-nowrap">{call.phone_number ? formatPhone(call.phone_number) : "—"}</TableCell>
      <TableCell className="whitespace-nowrap">{call.created_by_name ?? "—"}</TableCell>
      <TableCell className="whitespace-nowrap tabular-nums">{call.duration_formatted ?? formatDuration(call.duration_seconds)}</TableCell>
      <TableCell>{call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}</TableCell>
      <TableCell>{call.recording ? <CallRecordingPlayer leadId={call.lead} callId={call.id} seconds={call.recording.duration_seconds} /> :
        call.recording_url ? <a href={call.recording_url} target="_blank" rel="noreferrer" aria-label="Recording"><PlayCircle className="size-4" /></a> : null}</TableCell>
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
  const users = useUsers(1, 100, "", true);
  const { can } = useRole();
  const [adding, setAdding] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selectedCall, setSelectedCall] = useState<ApiCall | null>(null);

  const [params, setParams] = useSearchParams();
  const search = params.get("search") ?? "";
  const debounced = useDebouncedValue(search.trim());
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const direction = params.get("direction") ?? "all";
  const outcome = params.get("outcome") ?? "all";
  const statusesQ = useLeadStatuses();
  const by = params.get("by") ?? "all";
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const ordering = ["call_timestamp", "-call_timestamp", "duration_seconds", "-duration_seconds"].includes(params.get("sort") ?? "")
    ? params.get("sort")! : "-call_timestamp";

  function update(values: Record<string, string>, resetPage = true) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      for (const [key, value] of Object.entries(values)) {
        if (!value || value === "all") next.delete(key);
        else next.set(key, value);
      }
      if (resetPage) next.delete("page");
      return next;
    }, { replace: true });
  }

  function preset(value: string) {
    const today = nepalToday();
    const date = new Date(`${today}T00:00:00Z`);
    if (value === "last7") date.setUTCDate(date.getUTCDate() - 6);
    if (value === "month") date.setUTCDate(1);
    if (value === "custom") { update({ range: "custom" }); return; }
    update({ from: value === "all" ? "" : date.toISOString().slice(0, 10), to: value === "all" ? "" : today, range: value });
  }

  function sort(field: string) {
    update({ sort: ordering === field ? `-${field}` : field });
  }

  const filters: CallsFilters = useMemo(
    () => ({
      search: debounced || undefined,
      call_timestamp__gte: from ? `${from}T00:00:00+05:45` : undefined,
      call_timestamp__lte: to ? `${to}T23:59:59.999999+05:45` : undefined,
      ordering,
      direction: direction === "all" ? undefined : (direction as CallsFilters["direction"]),
      outcome: outcome === "all" ? undefined : outcome,
      created_by: by === "all" ? undefined : Number(by),
    }),
    [debounced, from, to, direction, outcome, by, ordering],
  );

  const list = useCalls({ ...filters, page, page_size: PAGE_SIZE });
  const summary = useCallsSummary(filters);
  const s = summary.data;
  const rows = list.data?.results ?? [];
  const count = list.data?.count ?? 0;

  async function handleExport() {
    setExporting(true);
    try {
      await callsService.export(filters);
      toast.success("Calls exported");
    } catch {
      toast.error("Could not export calls. Please try again.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Calls</h1>
        </div>
        <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={exporting || list.isLoading || list.isError || count === 0} onClick={() => void handleExport()}>
          {exporting ? <LoaderCircle className="animate-spin" /> : <Download />} {exporting ? "Exporting…" : "Export CSV"}
        </Button>
        {can("leads.log_activity") && (
          <Button aria-keyshortcuts="N" variant="brand" onClick={() => setAdding(true)}>
            <Plus /> Add call
          </Button>
        )}
        </div>
      </div>

      <LogCallDialog open={adding} onClose={() => setAdding(false)} pickLead />
      <CallDetailsSheet call={selectedCall} onClose={() => setSelectedCall(null)} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label="Total calls"
          value={s?.calls}
          sub={s && `${s.outbound} outbound · ${s.inbound} inbound`}
          loading={summary.isLoading}
        />
        <Kpi label="Talk time" value={talkTime(s?.talk_seconds)} loading={summary.isLoading} />
        <Kpi label="Average duration" value={s?.avg_seconds ? formatDuration(s.avg_seconds) : "0 sec"} loading={summary.isLoading} />
        <Kpi label="Connect rate" value={`${Math.round((s?.connect_rate ?? 0) * 100)}%`} loading={summary.isLoading} />
      </div>
      {summary.isError && <p role="alert" className="text-sm text-destructive">Could not load call statistics. <Button variant="ghost" size="sm" onClick={() => void summary.refetch()}>Retry</Button></p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader><CardDescription>Calls per day · NPT</CardDescription></CardHeader><CardContent>
          {summary.isLoading ? <Skeleton className="h-44 w-full" /> : s?.by_day.length ?
            <DailyBarChart data={s.by_day.map((d) => ({ date: d.date, value: d.calls }))} unit={["call", "calls"]} emptyText="No calls" /> :
            <p className="text-muted-foreground py-12 text-center text-sm">No calls to chart.</p>}
        </CardContent></Card>
        <Card><CardHeader><CardDescription>Top 10 callers</CardDescription></CardHeader><CardContent>
          {summary.isLoading ? <Skeleton className="h-44 w-full" /> : s?.by_user.length ?
            <MeterList rows={s.by_user.map((u) => ({ label: u.name, value: u.calls, share: s.total_calls ? Math.round(u.calls / s.total_calls * 100) : 0 }))} /> :
            <p className="text-muted-foreground py-12 text-center text-sm">No callers to show.</p>}
        </CardContent></Card>
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 border-b p-4">
          <div className="relative min-w-0 basis-full sm:basis-auto sm:flex-1">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              placeholder="Search calls…"
              className="pl-9"
              value={search}
              onChange={(e) => update({ search: e.target.value })}
            />
          </div>
          <Select value={params.get("range") ?? (from || to ? "custom" : "all")} onValueChange={preset}>
            <SelectTrigger className="w-36"><SelectValue placeholder="Date range" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All dates</SelectItem><SelectItem value="today">Today</SelectItem>
              <SelectItem value="last7">Last 7 days</SelectItem><SelectItem value="month">This month</SelectItem>
              <SelectItem value="custom">Custom</SelectItem>
            </SelectContent>
          </Select>
          <DateRange className="max-w-full [&_input]:min-w-0 [&_input]:w-32" from={from} to={to} onFromChange={(v) => update({ from: v, range: "custom" })} onToChange={(v) => update({ to: v, range: "custom" })} />
          <Select value={direction} onValueChange={(v) => update({ direction: v })}>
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
          <Select value={outcome} onValueChange={(v) => update({ outcome: v })}>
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
            <Select value={by} onValueChange={(v) => update({ by: v })}>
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
          <Button variant="ghost" size="sm" onClick={() => setParams({})}>Clear filters</Button>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-6"><Button variant="ghost" size="sm" onClick={() => sort("call_timestamp")}>When {ordering.endsWith("call_timestamp") && (ordering.startsWith("-") ? <ArrowDown /> : <ArrowUp />)}</Button></TableHead>
                <TableHead>Direction</TableHead>
                <TableHead>Lead</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>By</TableHead>
                <TableHead><Button variant="ghost" size="sm" onClick={() => sort("duration_seconds")}>Duration {ordering.endsWith("duration_seconds") && (ordering.startsWith("-") ? <ArrowDown /> : <ArrowUp />)}</Button></TableHead>
                <TableHead>Outcome</TableHead>
                <TableHead>Recording</TableHead>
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
                <TableRow><TableCell colSpan={COLS} className="py-8 text-center">
                  Could not load calls. <Button variant="ghost" size="sm" onClick={() => void list.refetch()}>Retry</Button>
                </TableCell></TableRow>
              )}
              {!list.isLoading && !list.isError && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={COLS} className="text-muted-foreground py-10 text-center">
                    {search || from || to || direction !== "all" || outcome !== "all" || by !== "all" ? "No calls match these filters." : "No calls yet."}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((c) => (
                <CallRow key={c.id} call={c} onDetails={() => setSelectedCall(c)} />
              ))}
            </TableBody>
          </Table>
        </div>
        <Pager page={page} count={count} shown={rows.length} onPage={(next) => update({ page: String(next) }, false)} />
      </div>
    </div>
  );
}
