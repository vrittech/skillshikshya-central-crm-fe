import { Inbox } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ListPager } from "@/components/list-pager";
import { NoAccess } from "@/components/no-access";
import { ReasonDialog } from "@/components/reason-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/auth";
import { usePaymentAccounts } from "@/hooks/use-lead-config";
import {
  useDecidePaymentChange,
  usePaymentChanges,
  useWithdrawPaymentChange,
} from "@/hooks/use-payment-changes";
import { apiErrorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/leads-format";
import { agoText, correctionRows } from "@/lib/payment-corrections";
import { cn } from "@/lib/utils";
import type { PaymentChangeRequest, PaymentChangeStatus } from "@/types/payment-changes";

const APPROVE = "lead.approve_paymentchangerequest";
const WITHDRAWN = "Withdrawn by the requester.";

const TABS: { value: PaymentChangeStatus; label: string }[] = [
  { value: "pending", label: "Waiting" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "outdated", label: "Outdated" },
];

const STATUS_TONE: Record<PaymentChangeStatus, string> = {
  pending: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  approved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  rejected: "bg-destructive/10 text-destructive",
  outdated: "bg-muted text-muted-foreground",
};

const EMPTY_TEXT: Record<PaymentChangeStatus, string> = {
  pending: "No payment corrections are waiting.",
  approved: "No payment corrections have been approved yet.",
  rejected: "No payment corrections have been rejected.",
  outdated: "No payment corrections are outdated.",
};

/** Payment corrections inbox: approve or reject corrections asked by staff. */
export default function PaymentChangesPage() {
  const { hasPerm } = useAuth();
  if (!hasPerm(APPROVE)) {
    return (
      <NoAccess message="You don’t have permission to review payment corrections. Ask an accounts manager to approve them." />
    );
  }
  return <PaymentChangesInbox />;
}

function PaymentChangesInbox() {
  const { user } = useAuth();
  const { data: accountsData } = usePaymentAccounts();
  const accounts = accountsData?.results ?? [];
  const [status, setStatus] = useState<PaymentChangeStatus>("pending");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [rejecting, setRejecting] = useState<PaymentChangeRequest | null>(null);

  const query = usePaymentChanges({ status, page, pageSize });
  const decide = useDecidePaymentChange();
  const withdraw = useWithdrawPaymentChange();
  const rows = query.data?.results ?? [];
  const count = query.data?.count ?? 0;
  const busy = decide.isPending || withdraw.isPending;
  const rejectingPending =
    rejecting != null &&
    decide.isPending &&
    decide.variables?.id === rejecting.id &&
    !decide.variables.approve;

  const changeStatus = (next: string) => {
    setStatus(next as PaymentChangeStatus);
    setPage(1);
  };

  // Removing the last row of a later page leaves the page behind: go back one.
  const afterDecision = () => {
    if (rows.length === 1 && page > 1) setPage(page - 1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Payment corrections</h1>
        <p className="font-general-sans mt-1 leading-5 text-[#4a5565] dark:text-muted-foreground">
          Check payment corrections asked by staff and approve or reject them. Nobody decides their own request.
        </p>
      </div>

      <Tabs value={status} onValueChange={changeStatus}>
        <TabsList className="w-full sm:w-fit">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="sm:flex-none">
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="bg-card overflow-hidden rounded-lg border">
        {query.isLoading && (
          <div className="space-y-4 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-5 w-48 max-w-full" />
                <Skeleton className="h-4 w-72 max-w-full" />
                <Skeleton className="h-4 w-56 max-w-full" />
              </div>
            ))}
          </div>
        )}

        {!query.isLoading && query.isError && (
          <div className="px-4 py-12 text-center">
            <p className="text-sm font-medium">Could not load payment corrections.</p>
            <p className="text-muted-foreground mt-1 text-xs">
              {apiErrorMessage(query.error, "The server refused the request.")}
            </p>
            <Button size="sm" variant="outline" className="mt-3" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        )}

        {!query.isLoading && !query.isError && rows.length === 0 && (
          <div className="px-4 py-14 text-center">
            <Inbox className="text-muted-foreground mx-auto size-8 opacity-40" />
            <p className="text-muted-foreground mt-2 text-sm">{EMPTY_TEXT[status]}</p>
          </div>
        )}

        {!query.isLoading && !query.isError && rows.length > 0 && (
          <ul className="divide-border divide-y">
            {rows.map((c) => {
              const diff = correctionRows(c.changes, c.snapshot, accounts);
              const own = c.requested_by != null && c.requested_by === user?.id;
              const decidingThis = decide.isPending && decide.variables?.id === c.id;
              const approvingThis = decidingThis && decide.variables?.approve === true;
              const rejectingThis = decidingThis && decide.variables?.approve === false;
              const withdrawingThis = withdraw.isPending && withdraw.variables === c.id;
              const withdrawn = c.status === "rejected" && c.reject_reason === WITHDRAWN;
              return (
                <li key={c.id} className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={`/leads/${c.lead}`}
                        className="font-semibold break-words hover:underline focus-visible:underline"
                      >
                        {c.student_name || c.lead_name}
                      </Link>
                      <p className="text-muted-foreground text-sm break-words">{c.course_name}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
                          STATUS_TONE[c.status],
                        )}
                      >
                        {c.status_display}
                      </span>
                      <span className="text-muted-foreground text-xs" title={formatDateTime(c.created_at)}>
                        {agoText(c.created_at)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1">
                    {diff.map((row) => (
                      <p key={row.field} className="text-sm break-words">
                        <span className="font-medium">{row.label}:</span>{" "}
                        <span className="text-muted-foreground line-through decoration-muted-foreground/50">
                          {row.before}
                        </span>{" "}
                        <span aria-hidden>→</span>{" "}
                        <span className="font-medium">{row.after}</span>
                      </p>
                    ))}
                  </div>

                  <p className="mt-2 text-sm break-words">“{c.reason}”</p>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-muted-foreground text-xs">
                      Asked by {c.requested_by_name || "—"}
                      {c.decided_at
                        ? ` · ${withdrawn ? "Withdrawn" : c.status === "approved" ? "Approved" : c.status === "rejected" ? "Rejected" : "Marked outdated"}${
                            c.decided_by_name && !withdrawn ? ` by ${c.decided_by_name}` : ""
                          } on ${formatDateTime(c.decided_at)}`
                        : ""}
                    </p>

                    {c.status === "pending" && (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {own ? (
                          <>
                            <span className="text-muted-foreground text-xs">
                              You asked for this — someone else decides.
                            </span>
                            <Button
                              size="sm"
                              variant="outline"
                              loading={withdrawingThis}
                              disabled={busy}
                              onClick={() =>
                                withdraw.mutate(c.id, { onSuccess: afterDecision })
                              }
                            >
                              Withdraw
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              loading={rejectingThis && !rejecting}
                              disabled={busy}
                              onClick={() => setRejecting(c)}
                            >
                              Reject
                            </Button>
                            <Button
                              size="sm"
                              variant="brand"
                              loading={approvingThis}
                              disabled={busy}
                              onClick={() =>
                                decide.mutate(
                                  { id: c.id, approve: true },
                                  { onSuccess: afterDecision },
                                )
                              }
                            >
                              Approve
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {c.status === "rejected" && c.reject_reason && (
                    <p className="text-muted-foreground mt-2 text-xs break-words">
                      {withdrawn
                        ? "Withdrawn by the requester."
                        : `Rejected: “${c.reject_reason}”`}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {!query.isLoading && !query.isError && (
          <ListPager
            page={page}
            pageSize={pageSize}
            count={count}
            noun="payment corrections"
            onPage={setPage}
            onPageSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
          />
        )}
      </div>

      <ReasonDialog
        open={rejecting != null}
        onClose={() => {
          if (!rejectingPending) setRejecting(null);
        }}
        title="Reject payment correction"
        description={
          rejecting
            ? `${rejecting.student_name || rejecting.lead_name} · ${rejecting.course_name}`
            : undefined
        }
        confirmLabel="Reject"
        destructive
        pending={rejectingPending}
        onConfirm={(reason) =>
          rejecting &&
          decide.mutate(
            { id: rejecting.id, approve: false, reason },
            { onSuccess: () => setRejecting(null) },
          )
        }
      />
    </div>
  );
}
