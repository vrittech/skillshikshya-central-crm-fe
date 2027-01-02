import { CheckCheck, FilePenLine, RefreshCw, Undo2, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ListPager } from "@/components/list-pager";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useDecidePaymentCorrection,
  usePaymentCorrections,
} from "@/hooks/use-payment-changes";
import { apiErrorMessage } from "@/lib/api";
import { formatDateTime, formatNPR, timeAgo } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { RejectCorrectionDialog } from "@/pages/leads/components/payment-correction";
import type {
  ApiPaymentCorrection,
  ApiPaymentCorrectionStatus,
} from "@/types/payment-changes";

type TabStatus = "pending" | "approved" | "rejected" | "outdated";

const TABS: { value: TabStatus; label: string }[] = [
  { value: "pending", label: "Waiting" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "outdated", label: "Outdated" },
];

const EMPTY_TEXT: Record<TabStatus, string> = {
  pending: "No corrections are waiting for approval.",
  approved: "No approved corrections yet.",
  rejected: "No rejected corrections yet.",
  outdated: "No outdated correction requests.",
};

const STATUS_TONE: Record<ApiPaymentCorrectionStatus, string> = {
  pending: "bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  approved: "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  rejected: "bg-destructive/10 text-destructive",
  outdated: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground",
};

function relativeAgo(iso: string) {
  const text = timeAgo(iso);
  return text === "just now" ? text : `${text} ago`;
}

function StatusBadge({ correction }: { correction: Pick<ApiPaymentCorrection, "status" | "status_display"> }) {
  return (
    <Badge
      variant="secondary"
      className={cn(STATUS_TONE[correction.status] ?? "bg-muted text-muted-foreground")}
    >
      {correction.status_display}
    </Badge>
  );
}

/**
 * Payment corrections approval inbox: every request, newest first, in four
 * tabs — Waiting (the default), Approved, Rejected and Outdated. Approve
 * applies immediately; Reject asks for a reason. Both are disabled while a
 * decision is in flight so nothing can be pressed twice.
 */
export default function PaymentCorrectionsPage() {
  const [tab, setTab] = useState<TabStatus>("pending");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [rejecting, setRejecting] = useState<ApiPaymentCorrection | null>(null);
  const q = usePaymentCorrections({ status: tab, page, page_size: pageSize });
  const decide = useDecidePaymentCorrection();
  const rows = q.data?.results ?? [];
  const pendingId = decide.isPending ? decide.variables?.id : null;
  const pendingAction = decide.isPending ? decide.variables?.action : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Payment corrections</h1>
        <p className="font-general-sans mt-1 leading-5 text-[#4a5565] dark:text-muted-foreground">
          Review payment correction requests from your team.
        </p>
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v as TabStatus);
          setPage(1);
        }}
        className="space-y-4"
      >
        <TabsList className="w-full sm:w-fit">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="bg-card overflow-hidden rounded-lg border">
        {q.isLoading ? (
          <ul className="divide-border divide-y">
            {Array.from({ length: 4 }).map((_, i) => (
              <li key={i} className="space-y-2 p-4">
                <Skeleton className="h-4 w-48 max-w-full" />
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </li>
            ))}
          </ul>
        ) : q.isError ? (
          <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
            <FilePenLine className="text-muted-foreground size-8 opacity-40" />
            <div>
              <p className="text-sm font-medium">Could not load payment corrections.</p>
              <p className="text-muted-foreground mt-1 text-sm">
                {apiErrorMessage(q.error, "Please try again.")}
              </p>
            </div>
            <Button size="sm" variant="outline" loading={q.isFetching} onClick={() => void q.refetch()}>
              <RefreshCw /> Try again
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
            <FilePenLine className="text-muted-foreground size-8 opacity-40" />
            <p className="text-muted-foreground text-sm">{EMPTY_TEXT[tab]}</p>
          </div>
        ) : (
          <ul className="divide-border divide-y">
            {rows.map((c) => (
              <li key={c.id} className="space-y-3 p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Link
                        to={`/leads/${c.lead}?enrollment=${c.enrollment}`}
                        className="font-semibold break-words hover:underline"
                      >
                        {c.lead_name}
                      </Link>
                      <span className="text-muted-foreground text-sm break-words">
                        {c.course_name || "—"}
                      </span>
                      <StatusBadge correction={c} />
                    </div>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      Payment {formatNPR(Number(c.payment_amount))} · {c.payment_status}
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                    Change
                  </p>
                  <ul className="space-y-0.5 text-sm">
                    {c.summary.map((line) => (
                      <li key={line} className="break-words">
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="text-sm">
                  <span className="text-muted-foreground">Reason: </span>
                  <span className="break-words">“{c.reason}”</span>
                </div>

                <div className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  <span>Asked by {c.requested_by_name || "—"}</span>
                  <span title={formatDateTime(c.created_at)}>{relativeAgo(c.created_at)}</span>
                </div>

                {c.status !== "pending" && (
                  <p className="text-muted-foreground text-xs break-words">
                    {c.decided_by_name ? `${c.status_display} by ${c.decided_by_name}` : c.status_display}
                    {c.decided_at ? ` · ${formatDateTime(c.decided_at)}` : ""}
                    {c.reject_reason ? `: “${c.reject_reason}”` : ""}
                  </p>
                )}

                {c.status === "pending" && (c.can_decide || c.can_withdraw) && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {c.can_withdraw && (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={pendingId === c.id && pendingAction === "withdraw"}
                        disabled={decide.isPending}
                        onClick={() => decide.mutate({ id: c.id, action: "withdraw" })}
                      >
                        <Undo2 /> Withdraw
                      </Button>
                    )}
                    {c.can_decide && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          loading={pendingId === c.id && pendingAction === "reject"}
                          disabled={decide.isPending}
                          onClick={() => setRejecting(c)}
                        >
                          <X /> Reject
                        </Button>
                        <Button
                          size="sm"
                          variant="brand"
                          loading={pendingId === c.id && pendingAction === "approve"}
                          disabled={decide.isPending}
                          onClick={() => decide.mutate({ id: c.id, action: "approve" })}
                        >
                          <CheckCheck /> Approve
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {!q.isLoading && !q.isError && (
          <ListPager
            page={page}
            pageSize={pageSize}
            count={q.data?.count ?? 0}
            noun="requests"
            onPage={setPage}
            onPageSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
          />
        )}
      </div>

      <RejectCorrectionDialog
        open={rejecting != null}
        onClose={() => setRejecting(null)}
        changeId={rejecting?.id ?? 0}
        summary={rejecting?.summary ?? []}
      />
    </div>
  );
}
