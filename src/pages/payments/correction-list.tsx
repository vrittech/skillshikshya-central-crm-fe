import { FilePenLine, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ListPager } from "@/components/list-pager";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDecideCorrection, usePaymentChanges } from "@/hooks/use-payment-changes";
import { apiErrorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/leads-format";
import { ago } from "@/lib/tasks";
import { ChangeLines, RejectCorrectionDialog } from "@/pages/leads/components/payment-correction";
import type { ApiPaymentChange, PaymentChangeListParams, PaymentChangeStatus } from "@/types/payment-changes";

const STATUS_TONE: Record<PaymentChangeStatus, string> = {
  pending: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  approved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  rejected: "bg-destructive/10 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
  outdated: "bg-muted text-muted-foreground",
};

/** Payment corrections, newest first, a page at a time: the inbox, or the ones I asked for. */
export function CorrectionList({
  filter,
  emptyText,
}: {
  filter: Pick<PaymentChangeListParams, "status" | "mine">;
  emptyText: string;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [rejecting, setRejecting] = useState<ApiPaymentChange | null>(null);
  const q = usePaymentChanges({ ...filter, page, page_size: pageSize });
  const rows = q.data?.results ?? [];
  // Deciding the last row of the last page leaves that page empty.
  if (q.isError && page > 1) setPage(1);

  if (q.isLoading)
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading corrections">
        {[1, 2, 3].map((n) => (
          <Skeleton key={n} className="h-28 w-full rounded-lg" />
        ))}
      </div>
    );
  if (q.isError)
    return (
      <div role="alert" className="bg-card flex flex-col items-center gap-3 rounded-lg border py-14 text-center">
        <TriangleAlert className="text-destructive size-8" />
        <p className="text-muted-foreground text-sm">{apiErrorMessage(q.error, "Could not load the corrections")}</p>
        <Button variant="outline" size="sm" onClick={() => void q.refetch()}>
          Try again
        </Button>
      </div>
    );

  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      {rows.length === 0 ? (
        <div className="py-14 text-center">
          <FilePenLine className="text-muted-foreground mx-auto size-8 opacity-40" />
          <p className="text-muted-foreground mt-2 text-sm">{emptyText}</p>
        </div>
      ) : (
        <ul className="divide-border divide-y">
          {rows.map((change) => (
            <CorrectionRow key={change.id} change={change} onReject={() => setRejecting(change)} />
          ))}
        </ul>
      )}
      <ListPager
        page={page}
        pageSize={pageSize}
        count={q.data?.count ?? 0}
        noun="corrections"
        onPage={setPage}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />
      <RejectCorrectionDialog change={rejecting} onClose={() => setRejecting(null)} />
    </div>
  );
}

function CorrectionRow({ change: c, onReject }: { change: ApiPaymentChange; onReject: () => void }) {
  const decide = useDecideCorrection();
  return (
    <li className="flex flex-col gap-3 p-4 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link to={`/leads/${c.lead}?enrollment=${c.enrollment}`} className="font-semibold hover:underline">
            {c.lead_name}
          </Link>
          <span className="text-muted-foreground text-sm">{c.course_name}</span>
          <Badge variant="secondary" className={STATUS_TONE[c.status]}>
            {c.status_display}
          </Badge>
        </div>
        <ChangeLines changes={c.changes} />
        <p className="text-sm break-words">“{c.reason}”</p>
        <p className="text-muted-foreground text-xs">
          Asked by {c.requested_by_name ?? "a deleted user"}{" "}
          <time dateTime={c.created_at} title={formatDateTime(c.created_at)}>
            {ago(c.created_at)}
          </time>
        </p>
        <Outcome change={c} />
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {c.can_decide && (
          <>
            <Button size="sm" variant="outline" disabled={decide.isPending} onClick={onReject}>
              Reject
            </Button>
            <Button
              size="sm"
              variant="brand"
              loading={decide.isPending}
              onClick={() => decide.mutate({ id: c.id, action: "approve" })}
            >
              Approve
            </Button>
          </>
        )}
        {c.can_cancel && (
          <Button
            size="sm"
            variant="outline"
            loading={decide.isPending}
            onClick={() => decide.mutate({ id: c.id, action: "withdraw" })}
          >
            Withdraw
          </Button>
        )}
      </div>
    </li>
  );
}

/** Who decided it and when, with the reason it wasn't applied. */
function Outcome({ change: c }: { change: ApiPaymentChange }) {
  if (c.status === "pending") return null;
  return (
    <p className="text-muted-foreground text-xs">
      {c.status_display}
      {c.decided_by_name && ` by ${c.decided_by_name}`}
      {c.decided_at && `, ${formatDateTime(c.decided_at)}`}
      {c.reject_reason && `: ${c.reject_reason}`}
    </p>
  );
}
