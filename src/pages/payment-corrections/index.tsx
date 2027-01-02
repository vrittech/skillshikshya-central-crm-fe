import { FilePenLine } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { ListPager } from "@/components/list-pager";
import { NoAccess } from "@/components/no-access";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/auth";
import {
  useDecidePaymentCorrection,
  usePaymentCorrectionRights,
  usePaymentCorrectionWaitingCount,
  usePaymentCorrections,
} from "@/hooks/use-payment-changes";
import { apiErrorMessage } from "@/lib/api";
import { formatDateTime, timeAgo } from "@/lib/leads-format";
import { correctionSummary } from "@/lib/payment-corrections";
import {
  CorrectionStatusBadge,
  RejectCorrectionDialog,
} from "@/pages/leads/components/payment-corrections";
import type { ApiPaymentCorrectionRequest, ApiPaymentCorrectionStatus } from "@/types/leads-api";

const TABS: { value: ApiPaymentCorrectionStatus; label: string }[] = [
  { value: "pending", label: "Waiting" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "outdated", label: "Outdated" },
];

export default function PaymentCorrectionsPage() {
  const rights = usePaymentCorrectionRights();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const requested = params.get("status") as ApiPaymentCorrectionStatus | null;
  const status = TABS.some((t) => t.value === requested) ? (requested as ApiPaymentCorrectionStatus) : "pending";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [rejecting, setRejecting] = useState<ApiPaymentCorrectionRequest | null>(null);
  const decide = useDecidePaymentCorrection();
  const countQ = usePaymentCorrectionWaitingCount(rights.approve);
  const q = usePaymentCorrections({ status, page, page_size: pageSize }, rights.approve);
  const rows = q.data?.results ?? [];

  if (!rights.approve) return <NoAccess />;

  function setStatus(next: string) {
    setPage(1);
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        if (next === "pending") out.delete("status");
        else out.set("status", next);
        return out;
      },
      { replace: true },
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Payment corrections</h1>
        <p className="font-general-sans text-muted-foreground mt-1 leading-5">
          Check each requested change before it is applied. Nobody can approve their own request.
        </p>
      </div>

      <Tabs value={status} onValueChange={setStatus}>
        <TabsList className="max-w-full">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
              {tab.value === "pending" && (countQ.data ?? 0) > 0 && (
                <Badge variant="brand" className="ml-1 px-1.5 py-0 text-[10px]">
                  {countQ.data}
                </Badge>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {q.isError ? (
        <ErrorState
          title="Couldn't load payment corrections."
          description={apiErrorMessage(q.error, "Check your connection and try again.")}
          onRetry={() => void q.refetch()}
        />
      ) : q.isLoading ? (
        <div className="space-y-3" aria-label="Loading payment corrections">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-lg" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<FilePenLine />}
          title={`No ${status === "pending" ? "waiting" : status} corrections.`}
          description={
            status === "pending"
              ? "New correction requests will appear here."
              : "Nothing has this status yet."
          }
        />
      ) : (
        <div className="bg-card overflow-hidden rounded-lg border">
          <ul className="divide-border divide-y">
            {rows.map((c) => {
              const mine = c.requested_by != null && c.requested_by === user?.id;
              const canDecide = c.status === "pending" && !mine && c.can_decide !== false;
              const canWithdraw = c.status === "pending" && mine && c.can_withdraw !== false;
              const busy = decide.isPending && decide.variables?.id === c.id;
              return (
                <li key={c.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-4">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/leads/${c.lead}?enrollment=${c.enrollment}`}
                        className="font-semibold break-words hover:underline"
                      >
                        {c.student_name || c.lead_name || `Lead #${c.lead}`}
                      </Link>
                      <CorrectionStatusBadge correction={c} />
                      {c.course_name && <span className="text-muted-foreground text-sm">{c.course_name}</span>}
                    </div>
                    <div className="space-y-0.5 text-sm break-words">
                      {correctionSummary(c).map((line) => (
                        <p key={line}>{line}</p>
                      ))}
                    </div>
                    <p className="text-muted-foreground text-sm break-words">
                      Reason: “{c.reason}”
                    </p>
                    {c.status === "rejected" && c.reject_reason && (
                      <p className="text-destructive text-sm break-words">Reject reason: “{c.reject_reason}”</p>
                    )}
                    <p className="text-muted-foreground text-xs">
                      Asked by {c.requested_by_name || "—"} ·{" "}
                      <span title={formatDateTime(c.created_at)}>{timeAgo(c.created_at)} ago</span>
                      {c.decided_by_name && c.status !== "pending"
                        ? ` · decided by ${c.decided_by_name}`
                        : ""}
                    </p>
                    {c.status === "pending" && mine && (
                      <p className="text-muted-foreground text-xs">
                        You asked for this, so someone else must approve or reject it.
                      </p>
                    )}
                  </div>
                  {(canDecide || canWithdraw) && (
                    <div className="flex flex-wrap items-start gap-2 sm:justify-end">
                      {canDecide && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={decide.isPending}
                            onClick={() => setRejecting(c)}
                          >
                            Reject
                          </Button>
                          <Button
                            size="sm"
                            variant="brand"
                            loading={busy && decide.variables?.action === "approve"}
                            disabled={decide.isPending}
                            onClick={() => decide.mutate({ id: c.id, action: "approve" })}
                          >
                            Approve
                          </Button>
                        </>
                      )}
                      {canWithdraw && (
                        <Button
                          size="sm"
                          variant="outline"
                          loading={busy && decide.variables?.action === "withdraw"}
                          disabled={decide.isPending}
                          onClick={() => decide.mutate({ id: c.id, action: "withdraw" })}
                        >
                          Withdraw
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <ListPager
            page={page}
            pageSize={pageSize}
            count={q.data?.count ?? 0}
            noun="corrections"
            onPage={setPage}
            onPageSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
          />
        </div>
      )}

      <RejectCorrectionDialog
        open={rejecting != null}
        onClose={() => setRejecting(null)}
        correction={rejecting}
      />
    </div>
  );
}
