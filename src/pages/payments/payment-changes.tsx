import { FilePenLine } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ListPager } from "@/components/list-pager";
import { NoAccess } from "@/components/no-access";
import { ReasonDialog } from "@/components/reason-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/auth";
import {
  APPROVE_PAYMENT_CORRECTIONS,
  useDecidePaymentChange,
  usePaymentChanges,
} from "@/hooks/use-payment-changes";
import { apiErrorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/leads-format";
import { ago } from "@/lib/tasks";
import { CorrectionStatusBadge } from "@/pages/leads/components/payment-correction";
import type { ApiPaymentChange, ApiPaymentChangeStatus } from "@/types/payment-changes";

const TABS: { value: ApiPaymentChangeStatus; label: string; empty: string }[] = [
  { value: "pending", label: "Waiting", empty: "No corrections waiting for approval." },
  { value: "approved", label: "Approved", empty: "No approved corrections yet." },
  { value: "rejected", label: "Rejected", empty: "No rejected corrections yet." },
  { value: "outdated", label: "Outdated", empty: "No outdated requests." },
];

/**
 * Payment corrections inbox: waiting requests (the default), approved,
 * rejected and outdated ones, newest first. Approvers see before → after of
 * each changed field and approve or reject; the requester can withdraw.
 */
export default function PaymentCorrectionsPage() {
  const { hasPerm } = useAuth();
  const allowed = hasPerm(APPROVE_PAYMENT_CORRECTIONS);
  const [status, setStatus] = useState<ApiPaymentChangeStatus>("pending");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [rejecting, setRejecting] = useState<ApiPaymentChange | null>(null);
  const q = usePaymentChanges({ status, page, page_size: pageSize }, allowed);
  const decide = useDecidePaymentChange();

  if (!allowed) return <NoAccess />;

  const rows = q.data?.results ?? [];
  const tab = TABS.find((t) => t.value === status) ?? TABS[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Payment corrections</h1>
        <p className="font-general-sans mt-1 leading-5 text-[#4a5565]">
          Requests to fix a payment. Someone other than the person who asked approves or rejects each one.
        </p>
      </div>

      <Tabs
        value={status}
        onValueChange={(v) => {
          setStatus(v as ApiPaymentChangeStatus);
          setPage(1);
        }}
      >
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="bg-card overflow-hidden rounded-lg border">
        {q.isLoading && (
          <div className="divide-border divide-y">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="p-4">
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="mt-2 h-4 w-2/3" />
              </div>
            ))}
          </div>
        )}

        {q.isError && (
          <div className="space-y-3 px-4 py-12 text-center">
            <p className="text-muted-foreground text-sm">
              {apiErrorMessage(q.error, "Could not load payment corrections.")}
            </p>
            <Button size="sm" variant="outline" onClick={() => void q.refetch()}>
              Try again
            </Button>
          </div>
        )}

        {!q.isLoading && !q.isError && rows.length === 0 && (
          <div className="px-4 py-14 text-center">
            <FilePenLine className="text-muted-foreground mx-auto size-8 opacity-40" />
            <p className="text-muted-foreground mt-2 text-sm">{tab.empty}</p>
          </div>
        )}

        {!q.isLoading && !q.isError && rows.length > 0 && (
          <ul className="divide-border divide-y">
            {rows.map((c) => {
              const busy = decide.isPending;
              return (
                <li key={c.id} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/leads/${c.lead}?enrollment=${c.enrollment}`}
                        className="text-base font-semibold hover:underline"
                      >
                        {c.student_name || c.lead_name}
                      </Link>
                      <p className="text-muted-foreground text-xs">{c.course_name || "—"}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <span className="text-muted-foreground text-xs whitespace-nowrap">{ago(c.created_at)}</span>
                      {c.status !== "pending" && (
                        <CorrectionStatusBadge status={c.status} display={c.status_display} />
                      )}
                    </div>
                  </div>

                  <div className="grid gap-0.5">
                    {c.summary.map((s) => (
                      <p key={s} className="text-sm break-words">
                        {s}
                      </p>
                    ))}
                  </div>

                  <p className="text-muted-foreground text-sm break-words">“{c.reason}”</p>

                  <p className="text-muted-foreground text-xs">
                    Asked by {c.requested_by_name || "—"}
                    {c.decided_by_name && c.status !== "pending" && (
                      <>
                        {" "}
                        · {c.status_display} by {c.decided_by_name}
                        {c.decided_at ? `, ${formatDateTime(c.decided_at)}` : ""}
                      </>
                    )}
                  </p>
                  {c.reject_reason && (
                    <p className="text-destructive text-xs break-words">Reject reason: {c.reject_reason}</p>
                  )}

                  {c.status === "pending" && (c.can_decide || c.can_withdraw) && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {c.can_withdraw && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          loading={busy && decide.variables?.id === c.id && decide.variables.action === "withdraw"}
                          onClick={() => decide.mutate({ id: c.id, action: "withdraw" })}
                        >
                          Withdraw
                        </Button>
                      )}
                      {c.can_decide && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            loading={busy && decide.variables?.id === c.id && decide.variables.action === "reject"}
                            onClick={() => setRejecting(c)}
                          >
                            Reject
                          </Button>
                          <Button
                            size="sm"
                            variant="brand"
                            disabled={busy}
                            loading={busy && decide.variables?.id === c.id && decide.variables.action === "approve"}
                            onClick={() => decide.mutate({ id: c.id, action: "approve" })}
                          >
                            Approve
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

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
      </div>

      <ReasonDialog
        open={rejecting != null}
        onClose={() => setRejecting(null)}
        title="Reject payment correction"
        description={rejecting ? `${rejecting.student_name || rejecting.lead_name} · ${rejecting.summary.join("; ")}` : undefined}
        confirmLabel="Reject correction"
        destructive
        pending={decide.isPending}
        onConfirm={(reason) =>
          rejecting &&
          decide.mutate(
            { id: rejecting.id, action: "reject", reason },
            { onSuccess: () => setRejecting(null) },
          )
        }
      />
    </div>
  );
}
