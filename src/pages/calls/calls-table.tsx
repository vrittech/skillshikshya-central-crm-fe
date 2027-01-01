import { PhoneCall } from "lucide-react";
import { Link } from "react-router-dom";
import { SortHead } from "@/components/sort-head";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime, formatPhone } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import type { ApiCall, CallOrdering, CallSortKey } from "@/types/calls-api";
import { Direction, Recording } from "./call-parts";

const COLUMNS = 8;

/** A click anywhere opens the call, except on the lead and the recording, which have their own. */
function CallRow({ call, onOpen }: { call: ApiCall; onOpen: (call: ApiCall) => void }) {
  return (
    <TableRow className="cursor-pointer" onClick={() => onOpen(call)}>
      <TableCell className="pl-6 whitespace-nowrap">
        {/* A button, so the keyboard can open the call too. Its click reaches the row. */}
        <button type="button" className="cursor-pointer hover:underline" aria-haspopup="dialog">
          {formatDateTime(call.call_timestamp)}
        </button>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <Direction direction={call.direction} />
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
      <TableCell className="whitespace-nowrap tabular-nums">
        {call.phone_number ? formatPhone(call.phone_number) : "—"}
      </TableCell>
      <TableCell className="whitespace-nowrap">{call.created_by_name ?? "—"}</TableCell>
      <TableCell className="tabular-nums">{call.duration_formatted}</TableCell>
      <TableCell>{call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}</TableCell>
      <TableCell className="pr-6 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
        <Recording call={call} />
      </TableCell>
    </TableRow>
  );
}

export function CallsTable({
  calls,
  loading,
  stale,
  empty,
  sort,
  onSort,
  onOpen,
}: {
  calls: ApiCall[];
  loading: boolean;
  /** These are still the last filters' calls; the new ones are on their way. */
  stale: boolean;
  /** Shown when there are no calls. */
  empty: React.ReactNode;
  sort: CallOrdering;
  onSort: (sort: CallOrdering) => void;
  onOpen: (call: ApiCall) => void;
}) {
  const sorted = { key: sort.replace("-", "") as CallSortKey, desc: sort.startsWith("-") };
  // A newly picked column starts with its newest or longest calls.
  const sortBy = (key: CallSortKey) => onSort(sorted.key === key && sorted.desc ? key : `-${key}`);

  return (
    <Table className={cn("transition-opacity", stale && "opacity-60")} aria-busy={loading || stale}>
      <TableHeader>
        <TableRow>
          <SortHead label="When" k="call_timestamp" sort={sorted} onSort={sortBy} className="pl-6" />
          <TableHead>Direction</TableHead>
          <TableHead>Lead</TableHead>
          <TableHead>Phone</TableHead>
          <TableHead>Logged by</TableHead>
          <SortHead label="Duration" k="duration_seconds" sort={sorted} onSort={sortBy} />
          <TableHead>Outcome</TableHead>
          <TableHead className="pr-6">Recording</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {loading &&
          Array.from({ length: 5 }).map((_, i) => (
            <TableRow key={i}>
              <TableCell colSpan={COLUMNS} className="px-6">
                <Skeleton className="h-6 w-full" />
              </TableCell>
            </TableRow>
          ))}
        {!loading && calls.length === 0 && (
          <TableRow>
            <TableCell colSpan={COLUMNS} className="py-14 text-center">
              <PhoneCall className="text-muted-foreground mx-auto size-8 opacity-40" />
              <div className="text-muted-foreground mt-2 text-sm">{empty}</div>
            </TableCell>
          </TableRow>
        )}
        {calls.map((call) => (
          <CallRow key={call.id} call={call} onOpen={onOpen} />
        ))}
      </TableBody>
    </Table>
  );
}
