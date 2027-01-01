import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  PhoneIncoming,
  MessageCircle,
  PhoneOutgoing,
  PlayCircle,
  Plus,
  Search,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { DateRange } from "@/components/date-range";
import { Chip } from "@/components/chips";
import { ErrorState } from "@/components/states/error-state";
import { Button } from "@/components/ui/button";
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
import { useCalls, useCallsSummary } from "@/hooks/use-calls";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { useUsers } from "@/hooks/use-users";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import { apiErrorMessage } from "@/lib/api";
import { fileNameFrom, saveBlob } from "@/lib/download";
import { formatDateTime, formatDue, formatPhone, nepalToday } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { callsService } from "@/services/calls.service";
import type { ApiCall } from "@/types/calls-api";
import { CallOverview } from "./call-overview";
import { CallSheet } from "./call-sheet";
import { DIRECTION_LABELS } from "./direction-labels";
import { type DatePreset, presetRange, useCallFilters } from "./use-call-filters";

const PAGE_SIZE = 20;
const COLS = 8;

const PRESETS: { key: DatePreset; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "week", label: "Last 7 days" },
  { key: "month", label: "This month" },
];

function CallRow({ call, onOpen }: { call: ApiCall; onOpen: () => void }) {
  const outbound = call.direction === "outbound";
  const whatsapp = call.direction === "whatsapp";
  const DirectionIcon = whatsapp ? MessageCircle : outbound ? PhoneOutgoing : PhoneIncoming;
  // Links and the recording player in a row do their own thing; the rest opens the call.
  const open = (target: EventTarget) => {
    if (!(target instanceof Element) || !target.closest("a, button, audio, input")) onOpen();
  };
  return (
    <TableRow
      tabIndex={0}
      aria-label={`Call with ${call.lead_name}, ${formatDateTime(call.call_timestamp)}`}
      className="focus-visible:bg-muted/60 cursor-pointer outline-none"
      onClick={(e) => open(e.target)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) onOpen();
      }}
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
          {DIRECTION_LABELS[call.direction]}
        </span>
      </TableCell>
      <TableCell className="whitespace-nowrap tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          {call.duration_formatted}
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
  if (!shown) return null;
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

function SortHead({
  field,
  ordering,
  onSort,
  children,
  className,
}: {
  field: "call_timestamp" | "duration_seconds";
  ordering: string;
  onSort: (ordering: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  const descending = ordering === `-${field}`;
  const active = descending || ordering === field;
  const Arrow = descending ? ArrowDown : ArrowUp;
  return (
    <TableHead className={className} aria-sort={active ? (descending ? "descending" : "ascending") : "none"}>
      <button
        type="button"
        className="inline-flex cursor-pointer items-center gap-1"
        // First click: newest or longest first; the next reverses it.
        onClick={() => onSort(descending ? field : `-${field}`)}
      >
        {children}
        {active && <Arrow className="size-3.5" aria-hidden />}
      </button>
    </TableHead>
  );
}

export default function CallsPage() {
  const users = useUsers(1, 100, "", true);
  const { can } = useRole();
  const [adding, setAdding] = useState(false);
  const [opened, setOpened] = useState<ApiCall | null>(null);
  const [exporting, setExporting] = useState(false);
  const statusesQ = useLeadStatuses();
  const { filters, ordering, page, search, setSearch, update, filtered, clear } = useCallFilters();

  const list = useCalls({ ...filters, ordering, page, page_size: PAGE_SIZE });
  const summary = useCallsSummary(filters);
  const rows = list.data?.results ?? [];
  const count = list.data?.count ?? 0;

  async function exportCsv() {
    setExporting(true);
    try {
      const { blob, disposition } = await callsService.export({ ...filters, ordering });
      saveBlob(blob, fileNameFrom(disposition, `calls-${nepalToday()}.csv`));
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not export calls"));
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
          {can("leads.export") && (
            <Button variant="outline" loading={exporting} onClick={() => void exportCsv()}>
              <Download /> Export CSV
            </Button>
          )}
          {can("leads.log_activity") && (
            <Button aria-keyshortcuts="N" variant="brand" onClick={() => setAdding(true)}>
              <Plus /> Add call
            </Button>
          )}
        </div>
      </div>

      <LogCallDialog open={adding} onClose={() => setAdding(false)} pickLead />
      <CallSheet call={opened} onClose={() => setOpened(null)} />

      <CallOverview summary={summary.data} loading={summary.isLoading} />

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 border-b p-4">
          <div className="relative min-w-[14rem] flex-1">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              placeholder="Search calls…"
              aria-label="Search calls"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map(({ key, label }) => {
              const range = presetRange(key);
              const active = filters.date_from === range.from && filters.date_to === range.to;
              return (
                <Chip
                  key={key}
                  active={active}
                  onClick={() => update({ date_from: active ? "" : range.from, date_to: active ? "" : range.to })}
                >
                  {label}
                </Chip>
              );
            })}
          </div>
          <DateRange
            className="flex-wrap"
            from={filters.date_from ?? ""}
            to={filters.date_to ?? ""}
            onFromChange={(v) => update({ date_from: v })}
            onToChange={(v) => update({ date_to: v })}
          />
          <Select value={filters.direction ?? "all"} onValueChange={(v) => update({ direction: v === "all" ? "" : v })}>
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
          <Select value={filters.outcome ?? "all"} onValueChange={(v) => update({ outcome: v === "all" ? "" : v })}>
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
            <Select
              value={filters.created_by ? String(filters.created_by) : "all"}
              onValueChange={(v) => update({ created_by: v === "all" ? "" : v })}
            >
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
          {filtered && (
            <Button variant="ghost" size="sm" onClick={clear}>
              Clear filters
            </Button>
          )}
        </div>

        {list.isError ? (
          <ErrorState
            className="m-4"
            title="Couldn't load the calls."
            // A page past the end is an error too, so retrying starts from page 1.
            onRetry={() => (page > 1 ? update({ page: "" }) : void list.refetch())}
          />
        ) : (
          <>
            <div className={cn("overflow-x-auto", list.isPlaceholderData && "opacity-60")}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortHead
                      field="call_timestamp"
                      ordering={ordering}
                      onSort={(v) => update({ ordering: v })}
                      className="pl-6"
                    >
                      When
                    </SortHead>
                    <TableHead>Lead</TableHead>
                    <TableHead>Direction</TableHead>
                    <SortHead field="duration_seconds" ordering={ordering} onSort={(v) => update({ ordering: v })}>
                      Duration
                    </SortHead>
                    <TableHead>Outcome</TableHead>
                    <TableHead>Logged by</TableHead>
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
                        {filtered ? "No calls match these filters." : "No calls yet."}
                      </TableCell>
                    </TableRow>
                  )}
                  {rows.map((c) => (
                    <CallRow key={c.id} call={c} onOpen={() => setOpened(c)} />
                  ))}
                </TableBody>
              </Table>
            </div>
            <Pager page={page} count={count} shown={rows.length} onPage={(p) => update({ page: String(p) })} />
          </>
        )}
      </div>
    </div>
  );
}
