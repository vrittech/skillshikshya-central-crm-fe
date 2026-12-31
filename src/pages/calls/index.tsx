import axios from "axios";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, PhoneCall, PlayCircle, Plus, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DateRange } from "@/components/date-range";
import { Segmented } from "@/components/segmented";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRole } from "@/context/role";
import { useCallBranches, useCalls, useCallsSummary, useExportCalls } from "@/hooks/use-calls";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { useUsers } from "@/hooks/use-users";
import {
  type CallsRange,
  type CallsView,
  DEFAULT_VIEW,
  RANGES,
  daysOf,
  filtersOf,
  isFiltered,
  nextSort,
  orderingOf,
  readView,
  showingText,
  writeView,
} from "@/lib/calls-view";
import { formatNepalDateTime, formatPhone, nepalToday } from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { LogCallDialog } from "@/pages/leads/components/log-call-dialog";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import type { ApiCall, CallsOrdering } from "@/types/calls-api";
import { CallDetailSheet } from "./call-detail-sheet";
import { CallsOverview } from "./calls-overview";
import { DirectionLabel } from "./direction-label";

const PAGE_SIZE = 20;
const COLS = 8;

/** A column heading that sorts the list: a click sorts by it, another reverses, the arrow shows which way. */
function SortHead({
  label,
  column,
  sort,
  onSort,
  className,
}: {
  label: string;
  column: "call_timestamp" | "duration_seconds";
  sort: CallsOrdering;
  onSort: (next: CallsOrdering) => void;
  className?: string;
}) {
  const active = sort === column || sort === `-${column}`;
  const descending = sort.startsWith("-");
  const Arrow = descending ? ArrowDown : ArrowUp;
  return (
    <TableHead className={className} aria-sort={active ? (descending ? "descending" : "ascending") : "none"}>
      <button
        type="button"
        onClick={() => onSort(nextSort(sort, column))}
        title={active ? "Reverse the order" : `Sort by ${label.toLowerCase()}`}
        className="hover:text-foreground -mx-1 inline-flex cursor-pointer items-center gap-1 rounded px-1 font-medium"
      >
        {label}
        <Arrow className={cn("size-3.5", !active && "opacity-0")} aria-hidden />
      </button>
    </TableHead>
  );
}

/** The recording cell: the uploaded recording's player, a typed link, or a dash. */
function Recording({ call }: { call: ApiCall }) {
  if (!call.recording && !call.recording_url) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-1.5">
      {call.recording && (
        <CallRecordingPlayer leadId={call.lead} callId={call.id} seconds={call.recording.duration_seconds} />
      )}
      {call.recording_url && (
        <a
          href={call.recording_url}
          target="_blank"
          rel="noreferrer"
          aria-label="Open recording"
          title="Open recording"
          className="text-muted-foreground hover:text-foreground"
        >
          <PlayCircle className="size-4" />
        </a>
      )}
    </span>
  );
}

/** One call. A click (or Enter) anywhere but the lead's name and the recording opens its details. */
function CallRow({ call, onOpen }: { call: ApiCall; onOpen: () => void }) {
  return (
    <TableRow
      tabIndex={0}
      className="cursor-pointer"
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) onOpen();
      }}
    >
      <TableCell className="pl-6 whitespace-nowrap">{formatNepalDateTime(call.call_timestamp)}</TableCell>
      <TableCell>
        <DirectionLabel direction={call.direction} />
      </TableCell>
      <TableCell>
        <Link
          to={`/leads/${call.lead}`}
          className="font-semibold hover:underline"
          onClick={(e) => e.stopPropagation()}
        >
          {call.lead_name}
        </Link>
        {call.lead_reference_number && (
          <p className="text-muted-foreground font-mono text-xs">{call.lead_reference_number}</p>
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap">{call.phone_number ? formatPhone(call.phone_number) : "—"}</TableCell>
      <TableCell className="whitespace-nowrap">{call.created_by_name ?? "—"}</TableCell>
      <TableCell className="whitespace-nowrap tabular-nums">{call.duration_formatted}</TableCell>
      <TableCell>{call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}</TableCell>
      <TableCell className="pr-6" onClick={(e) => e.stopPropagation()}>
        <Recording call={call} />
      </TableCell>
    </TableRow>
  );
}

function Pager({ page, count, onPage }: { page: number; count: number; onPage: (next: number) => void }) {
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  return (
    <div className="bg-muted/50 flex flex-wrap items-center justify-between gap-2 border-t px-6 py-3">
      <span className="text-muted-foreground text-sm">{showingText(page, PAGE_SIZE, count)}</span>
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

/**
 * A search box that is typed into freely while the address (and so the
 * requests) follows once typing pauses. `inAddress` is the search the address
 * holds; `write` puts a new one there. When the address changes some other way
 * (Clear filters, Back), the box follows it.
 */
function useSearchBox(inAddress: string, write: (text: string) => void) {
  const [typed, setTyped] = useState(inAddress);
  const debounced = useDebouncedValue(typed.trim(), 300);
  // What the address holds, as far as the box knows: its own last write, or what it last read.
  const known = useRef(inAddress);
  const latestWrite = useRef(write);
  useEffect(() => {
    latestWrite.current = write;
  });
  useEffect(() => {
    if (debounced === known.current) return;
    known.current = debounced;
    latestWrite.current(debounced);
  }, [debounced]);
  useEffect(() => {
    if (inAddress === known.current) return;
    known.current = inAddress;
    setTyped(inAddress);
  }, [inAddress]);
  return { typed, setTyped };
}

/**
 * The team's calls: figures and charts, a searchable list, one call's details
 * in a side panel and a CSV export. The filters, the sort and the page live in
 * the address (lib/calls-view.ts), and the figures, the list and the export
 * are all asked for with the same filters, so they agree.
 */
export default function CallsPage() {
  const { can } = useRole();
  const [params, setParams] = useSearchParams();
  const view = readView(params);
  const today = nepalToday();
  const filters = filtersOf(view, today);
  const days = daysOf(view, today);
  const filtered = isFiltered(view);

  /** Change the view. Anything but a page turn goes back to page 1. */
  function change(patch: Partial<CallsView>) {
    setParams(writeView({ ...view, page: 1, ...patch }), { replace: true });
  }

  const search = useSearchBox(view.search, (text) =>
    setParams((now) => writeView({ ...readView(now), search: text, page: 1 }), { replace: true }),
  );

  const list = useCalls({ ...filters, ordering: orderingOf(view.sort), page: view.page, page_size: PAGE_SIZE });
  const summary = useCallsSummary(filters);
  const exportCalls = useExportCalls();
  const users = useUsers(1, 100, "", true);
  const statuses = useLeadStatuses();
  const branches = useCallBranches();

  const rows = list.data?.results ?? [];
  const count = list.data?.count ?? 0;

  // A page past the end (an old link, or calls since filtered away) is refused: go back to the first.
  const pastTheEnd = view.page > 1 && axios.isAxiosError(list.error) && list.error.response?.status === 404;
  useEffect(() => {
    if (pastTheEnd) setParams((now) => writeView({ ...readView(now), page: 1 }), { replace: true });
  }, [pastTheEnd, setParams]);

  const [adding, setAdding] = useState(false);
  // The call open in the side panel: the row itself, so it needs no request and outlives a refetch.
  const [open, setOpen] = useState<ApiCall | null>(null);

  /** Every filter back to its default; the sort stays. The search box follows the address. */
  function clear() {
    setParams(writeView({ ...DEFAULT_VIEW, sort: view.sort }), { replace: true });
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Calls</h1>
          <p className="text-muted-foreground font-general-sans mt-1 leading-5">
            Every call the team logged, with talk time and who is calling.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            loading={exportCalls.isPending}
            disabled={list.isLoading || count === 0}
            title={count === 0 ? "No calls to export" : `Download ${count} ${count === 1 ? "call" : "calls"} as CSV`}
            onClick={() => exportCalls.mutate({ ...filters, ordering: orderingOf(view.sort) })}
          >
            <Download /> {exportCalls.isPending ? "Preparing…" : "Export CSV"}
          </Button>
          {can("leads.log_activity") && (
            <Button aria-keyshortcuts="N" variant="brand" onClick={() => setAdding(true)}>
              <Plus /> Add call
            </Button>
          )}
        </div>
      </div>

      <LogCallDialog open={adding} onClose={() => setAdding(false)} pickLead />
      <CallDetailSheet call={open} onClose={() => setOpen(null)} />

      <CallsOverview
        summary={summary.data}
        loading={summary.isLoading}
        failed={summary.isError}
        from={days.from}
        to={days.to}
      />

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="space-y-3 border-b p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full min-w-[12rem] sm:w-auto sm:flex-1">
              <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
              <Input
                placeholder="Search lead, phone, caller or notes…"
                aria-label="Search calls"
                className="pl-9"
                value={search.typed}
                onChange={(e) => search.setTyped(e.target.value)}
              />
            </div>
            <Select value={view.direction} onValueChange={(v) => change({ direction: v as CallsView["direction"] })}>
              <SelectTrigger className="w-[calc(50%-0.25rem)] sm:w-36" aria-label="Direction">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All directions</SelectItem>
                <SelectItem value="outbound">Outbound</SelectItem>
                <SelectItem value="inbound">Inbound</SelectItem>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
              </SelectContent>
            </Select>
            <Select value={view.outcome} onValueChange={(v) => change({ outcome: v })}>
              <SelectTrigger className="w-[calc(50%-0.25rem)] sm:w-44" aria-label="Outcome">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All outcomes</SelectItem>
                {/* An outcome from the address that is no longer a status still shows as picked. */}
                {view.outcome !== "all" && !(statuses.data?.results ?? []).some((s) => s.name === view.outcome) && (
                  <SelectItem value={view.outcome}>{view.outcome}</SelectItem>
                )}
                {(statuses.data?.results ?? []).map((s) => (
                  <SelectItem key={s.id} value={s.name}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {(users.data?.results.length ?? 0) > 0 && (
              <Select value={view.by} onValueChange={(v) => change({ by: v })}>
                <SelectTrigger className="w-[calc(50%-0.25rem)] sm:w-44" aria-label="Logged by">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Logged by anyone</SelectItem>
                  {view.by !== "all" && !users.data?.results.some((u) => String(u.id) === view.by) && (
                    <SelectItem value={view.by}>User #{view.by}</SelectItem>
                  )}
                  {users.data?.results.map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>
                      {u.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {/* Only someone who may look across branches gets any to pick from. */}
            {(branches.data?.length ?? 0) > 0 && (
              <Select value={view.branch} onValueChange={(v) => change({ branch: v })}>
                <SelectTrigger className="w-[calc(50%-0.25rem)] sm:w-40" aria-label="Branch">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All branches</SelectItem>
                  {branches.data?.map((b) => (
                    <SelectItem key={b.id} value={String(b.id)}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<CallsRange>
              label="Dates"
              className="max-w-full flex-wrap rounded-2xl"
              options={RANGES}
              value={view.range}
              onChange={(range) => change({ range, from: "", to: "" })}
            />
            {view.range === "custom" && (
              <DateRange
                className="flex-wrap"
                from={view.from}
                to={view.to}
                onFromChange={(from) => change({ from })}
                onToChange={(to) => change({ to })}
              />
            )}
            {filtered && (
              <Button variant="ghost" size="sm" className="ml-auto" onClick={clear}>
                <X /> Clear filters
              </Button>
            )}
          </div>
        </div>

        {list.isError && !pastTheEnd ? (
          <ErrorState
            className="m-4"
            title="Couldn't load the calls."
            onRetry={() => {
              void list.refetch();
              void summary.refetch();
            }}
          />
        ) : !list.isLoading && count === 0 ? (
          filtered ? (
            <EmptyState
              className="m-4"
              icon={<Search />}
              title="No calls match these filters"
              description="Try other dates, or clear the filters to see every call."
              action={
                <Button variant="outline" size="sm" onClick={clear}>
                  <X /> Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              className="m-4"
              icon={<PhoneCall />}
              title="No calls yet"
              description="Calls show here as soon as someone logs one on a lead."
              action={
                can("leads.log_activity") && (
                  <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
                    <Plus /> Add call
                  </Button>
                )
              }
            />
          )
        ) : (
          <>
            <Table className={cn("min-w-[52rem]", list.isPlaceholderData && "opacity-60")} aria-busy={list.isFetching}>
              <TableHeader>
                <TableRow>
                  <SortHead label="When" column="call_timestamp" sort={view.sort} onSort={(sort) => change({ sort })} className="pl-6" />
                  <TableHead>Direction</TableHead>
                  <TableHead>Lead</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Logged by</TableHead>
                  <SortHead label="Duration" column="duration_seconds" sort={view.sort} onSort={(sort) => change({ sort })} />
                  <TableHead>Outcome</TableHead>
                  <TableHead className="pr-6">Recording</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.isLoading &&
                  Array.from({ length: 6 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={COLS} className="pl-6">
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                    </TableRow>
                  ))}
                {rows.map((call) => (
                  <CallRow key={call.id} call={call} onOpen={() => setOpen(call)} />
                ))}
              </TableBody>
            </Table>
            {!list.isLoading && <Pager page={view.page} count={count} onPage={(page) => change({ page })} />}
          </>
        )}
      </div>
    </div>
  );
}
