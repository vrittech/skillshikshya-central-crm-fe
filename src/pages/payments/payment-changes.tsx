import { FilePenLine } from "lucide-react";
import { Fragment, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ListPager } from "@/components/list-pager";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ApiPaymentChangeStatus } from "@/types/leads-api";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePaymentChanges } from "@/hooks/use-payment-changes";
import { formatDateTime } from "@/lib/leads-format";
import { ChangeStatusBadge, EditDecisionMenu } from "@/pages/leads/components/payment-edit";

/**
 * Payment edits as a table: "approve" lists the edits waiting for approval
 * (Approve / Reject); "mine" lists the edits I asked for, every status, with
 * the reject reason (Cancel while waiting).
 */
export function PaymentChangesTable({ mode }: { mode: "approve" | "mine" }) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [status, setStatus] = useState<ApiPaymentChangeStatus | "all">(
    mode === "approve" ? "pending" : "all",
  );
  const q = usePaymentChanges({
    ...(mode === "mine" ? { mine: true } : {}),
    ...(status === "all" ? {} : { status }),
    page, page_size: pageSize,
  });
  const rows = q.data?.results ?? [];
  const cols = mode === "approve" ? 8 : 7;

  return (
    <div className="space-y-3">
      <Select
        value={status}
        onValueChange={(value) => {
          setStatus(value as ApiPaymentChangeStatus | "all");
          setPage(1);
        }}
      >
        <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All statuses</SelectItem>
          <SelectItem value="pending">Waiting</SelectItem>
          <SelectItem value="approved">Approved</SelectItem>
          <SelectItem value="rejected">Rejected</SelectItem>
          <SelectItem value="outdated">Outdated</SelectItem>
          <SelectItem value="cancelled">Cancelled</SelectItem>
        </SelectContent>
      </Select>
      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="overflow-x-auto">
          <Table className="min-w-[1050px] table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-[17%] whitespace-normal">Student</TableHead>
                <TableHead className="w-[14%] whitespace-normal">Course</TableHead>
                <TableHead className="w-[25%] whitespace-normal">Change</TableHead>
                <TableHead className="w-[16%] whitespace-normal">Reason</TableHead>
                <TableHead className="w-[10%] whitespace-normal">Status</TableHead>
                {mode === "approve" ? (
                  <TableHead className="w-[10%] whitespace-normal">Asked by</TableHead>
                ) : null}
                <TableHead className="w-[10%] whitespace-normal">When</TableHead>
                <TableHead className="w-16 whitespace-normal text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {q.isLoading &&
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={cols}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {q.isError && (
                <TableRow>
                  <TableCell colSpan={cols} className="text-destructive py-8 text-center">
                    Could not load corrections. Please try again.
                  </TableCell>
                </TableRow>
              )}
              {!q.isLoading && !q.isError && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={cols} className="py-14 text-center">
                    <FilePenLine className="text-muted-foreground mx-auto size-8 opacity-40" />
                    <p className="text-muted-foreground mt-2 text-sm">
                      {mode === "approve" ? "No edits waiting for approval." : "You haven't asked for any edits."}
                    </p>
                  </TableCell>
                </TableRow>
              )}
              {rows.map((c) => (
                <TableRow
                  key={c.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/leads/${c.lead}?enrollment=${c.enrollment}`)}
                >
                  <TableCell className="min-w-0 whitespace-normal align-top font-semibold [overflow-wrap:anywhere]">
                    <Link
                      className="hover:underline"
                      to={`/leads/${c.lead}?enrollment=${c.enrollment}`}
                      onClick={(event) => event.stopPropagation()}
                    >
                      {c.lead_name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground min-w-0 whitespace-normal align-top [overflow-wrap:anywhere]">
                    {c.course_name || "—"}
                  </TableCell>
                  <TableCell className="min-w-0 whitespace-normal align-top text-sm">
                    <ChangeSummary lines={c.summary} />
                  </TableCell>
                  <TableCell className="text-muted-foreground min-w-0 whitespace-normal align-top text-sm [overflow-wrap:anywhere]">
                    <p className="line-clamp-3" title={c.reason}>{c.reason}</p>
                    {c.status === "rejected" && c.reject_reason && (
                      <p className="text-destructive mt-0.5 text-xs">Rejected: {c.reject_reason}</p>
                    )}
                  </TableCell>
                <TableCell className="min-w-0 max-w-0 overflow-hidden whitespace-normal align-top">
                  <ChangeStatusBadge
                    change={c}
                    className="h-auto max-w-full whitespace-normal text-center leading-tight"
                  />
                  {c.decided_by_name && c.status !== "pending" && (
                    <p className="text-muted-foreground mt-0.5 text-xs">by {c.decided_by_name}</p>
                  )}
                </TableCell>
                {mode === "approve" && (
                  <TableCell className="text-muted-foreground min-w-0 whitespace-normal align-top [overflow-wrap:anywhere]">
                    {c.requested_by_name || "—"}
                    </TableCell>
                  )}
                  <TableCell className="text-muted-foreground min-w-0 whitespace-normal align-top text-xs [overflow-wrap:anywhere]">
                    <time dateTime={c.created_at} title={formatDateTime(c.created_at)}>
                      {timeAgo(c.created_at)}
                    </time>
                  </TableCell>
                  <TableCell onClick={(event) => event.stopPropagation()}>
                    <div className="flex justify-end">
                      <EditDecisionMenu change={c} canDecide={c.can_decide} canCancel={c.can_cancel} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <ListPager
          page={page}
          pageSize={pageSize}
          count={q.data?.count ?? 0}
          noun="edits"
          onPage={setPage}
          onPageSize={(n) => {
            setPageSize(n);
            setPage(1);
          }}
        />
      </div>
    </div>
  );
}

function ChangeSummary({ lines }: { lines: string[] }) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-2 gap-y-1 [overflow-wrap:anywhere]">
      <span className="text-muted-foreground text-xs font-medium">Before</span>
      <span className="text-muted-foreground text-xs font-medium">After</span>
      {lines.map((line) => {
        const colon = line.indexOf(": ");
        const field = colon >= 0 ? line.slice(0, colon) : "";
        const values = colon >= 0 ? line.slice(colon + 2) : line;
        const arrow = values.indexOf(" → ");
        const before = arrow >= 0 ? values.slice(0, arrow) : values;
        const after = arrow >= 0 ? values.slice(arrow + 3) : "—";
        return (
          <Fragment key={line}>
            {field && field !== "Amount" && (
              <span className="text-muted-foreground col-span-2 mt-1 text-[10px] font-medium">{field}</span>
            )}
            <span>{before}</span>
            <span>{after}</span>
          </Fragment>
        );
      })}
    </div>
  );
}

function timeAgo(value: string) {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 31_536_000], ["month", 2_592_000], ["week", 604_800],
    ["day", 86_400], ["hour", 3_600], ["minute", 60], ["second", 1],
  ];
  const [unit, size] = units.find(([, size]) => seconds >= size) ?? ["second", 1];
  return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(-Math.floor(seconds / size), unit);
}
