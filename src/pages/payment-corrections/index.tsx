import { ArrowRight, Check, ClipboardCheck, Undo2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ListPager } from "@/components/list-pager";
import { ReasonDialog } from "@/components/reason-dialog";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRole } from "@/context/role";
import { useDecideCorrection, usePaymentCorrections, useWaitingCorrectionCount } from "@/hooks/use-payment-corrections";
import { apiErrorMessage } from "@/lib/api";
import { formatDateTime, formatNPR, timeAgo } from "@/lib/leads-format";
import type { ApiPaymentCorrection, ApiPaymentCorrectionStatus } from "@/types/leads-api";

const TABS: { value: ApiPaymentCorrectionStatus; label: string; empty: string }[] = [
  { value: "waiting", label: "Waiting", empty: "No corrections are waiting for approval." },
  { value: "approved", label: "Approved", empty: "No corrections have been approved yet." },
  { value: "rejected", label: "Rejected", empty: "No corrections have been rejected." },
  { value: "outdated", label: "Outdated", empty: "No corrections are outdated." },
];

const STATUS_TONE: Record<ApiPaymentCorrectionStatus, string> = {
  waiting: "bg-amber-500/10 text-amber-700",
  approved: "bg-emerald-500/15 text-emerald-700",
  rejected: "bg-destructive/10 text-destructive",
  outdated: "bg-muted text-muted-foreground",
  withdrawn: "bg-muted text-muted-foreground",
};

const ago = (iso: string) => {
  const t = timeAgo(iso);
  return t === "just now" ? t : `${t} ago`;
};

/** The fields a correction changes, each as it was and as asked. */
function changedFields(c: ApiPaymentCorrection) {
  const rows: { label: string; from: string; to: string }[] = [];
  const add = (label: string, changed: boolean, from: string, to: string) => {
    if (changed) rows.push({ label, from: from || "—", to: to || "—" });
  };
  const before = Number(c.original_amount);
  const after = Number(c.requested_amount);
  add("Amount", before !== after, formatNPR(before), formatNPR(after));
  add(
    "Date",
    +new Date(c.original_payment_date) !== +new Date(c.requested_payment_date),
    formatDateTime(c.original_payment_date),
    formatDateTime(c.requested_payment_date),
  );
  add(
    "Account",
    c.original_account !== c.requested_account || c.original_account_name !== c.requested_account_name,
    c.original_account_name,
    c.requested_account_name,
  );
  const ref = [c.original_transaction_reference ?? "", c.requested_transaction_reference ?? ""];
  add("Reference", ref[0] !== ref[1], ref[0], ref[1]);
  const notes = [c.original_notes ?? "", c.requested_notes ?? ""];
  add("Notes", notes[0] !== notes[1], notes[0], notes[1]);
  return rows;
}

/** Payment corrections: approve or reject what others asked for, and see the past ones. */
export default function PaymentCorrectionsPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.value === params.get("status")) ?? TABS[0];
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const waiting = useWaitingCorrectionCount();
  const q = usePaymentCorrections({ status: tab.value, page, page_size: pageSize });
  const rows = q.data?.results ?? [];
  const decide = useDecideCorrection();
  const [rejecting, setRejecting] = useState<ApiPaymentCorrection | null>(null);

  // The last one of a page was decided: that page is gone.
  useEffect(() => {
    if (q.isError && page > 1) setPage(1);
  }, [q.isError, page]);

  function setTab(status: string) {
    setPage(1);
    setParams(status === "waiting" ? {} : { status }, { replace: true });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Payment corrections</h1>
        <p className="text-muted-foreground mt-1 leading-5">
          A payment changes only after someone other than the person who asked approves it.
        </p>
      </div>

      <Tabs value={tab.value} onValueChange={setTab}>
        <TabsList aria-label="Status">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
              {t.value === "waiting" && waiting > 0 && (
                <Badge variant="brand" className="ml-1 px-1.5 py-0 text-[10px]">
                  {waiting}
                </Badge>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {q.isPending ? (
        <div className="grid gap-3" aria-busy="true" aria-label="Loading corrections">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-lg" />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState
          title="Couldn't load the corrections."
          description={apiErrorMessage(q.error, "Check your connection and try again.")}
          onRetry={() => void q.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyState icon={<ClipboardCheck />} title={tab.empty} />
      ) : (
        <div className="bg-card overflow-hidden rounded-lg border">
          <ul className="divide-border divide-y">
            {rows.map((c) => (
              <CorrectionItem
                key={c.id}
                correction={c}
                busy={decide.isPending}
                acting={decide.isPending && decide.variables?.id === c.id ? decide.variables.action : null}
                onApprove={() => decide.mutate({ id: c.id, action: "approve" })}
                onReject={() => setRejecting(c)}
                onWithdraw={() => decide.mutate({ id: c.id, action: "withdraw" })}
              />
            ))}
          </ul>
          <ListPager
            page={page}
            pageSize={pageSize}
            count={q.data.count}
            noun="corrections"
            onPage={setPage}
            onPageSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
          />
        </div>
      )}

      <ReasonDialog
        open={rejecting != null}
        onClose={() => setRejecting(null)}
        title="Reject correction"
        description={rejecting ? `${rejecting.lead_name}: ${rejecting.summary.join("; ")}` : undefined}
        confirmLabel="Reject correction"
        destructive
        pending={decide.isPending}
        onConfirm={(reason) =>
          rejecting &&
          decide.mutate({ id: rejecting.id, action: "reject", reason }, { onSuccess: () => setRejecting(null) })
        }
      />
    </div>
  );
}

function CorrectionItem({
  correction: c,
  busy,
  acting,
  onApprove,
  onReject,
  onWithdraw,
}: {
  correction: ApiPaymentCorrection;
  busy: boolean;
  acting: "approve" | "reject" | "withdraw" | null;
  onApprove: () => void;
  onReject: () => void;
  onWithdraw: () => void;
}) {
  const { can } = useRole();
  return (
    <li className="space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold break-words">
            {can("leads.view") ? (
              <Link to={`/leads/${c.lead}?enrollment=${c.enrollment}`} className="text-brand hover:underline">
                {c.lead_name}
              </Link>
            ) : (
              c.lead_name
            )}
            <span className="text-muted-foreground font-normal"> · {c.course_name}</span>
          </p>
          <p className="text-muted-foreground mt-0.5 text-xs break-words">
            {c.payment == null ? "Deleted payment" : `Payment #${c.payment}`}: {formatNPR(Number(c.original_amount))} ·{" "}
            {formatDateTime(c.original_payment_date)} · {c.original_account_name || "no account"} ·{" "}
            {c.original_transaction_reference || "no ref"}
          </p>
        </div>
        <Badge variant="secondary" className={STATUS_TONE[c.status]}>
          {c.status_display}
        </Badge>
      </div>

      <dl className="grid gap-2">
        {changedFields(c).map((f) => (
          <div key={f.label} className="grid gap-1 sm:grid-cols-[6rem_1fr] sm:items-center">
            <dt className="text-muted-foreground text-xs">{f.label}</dt>
            <dd className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-sm sm:max-w-xl">
              <span className="bg-muted text-muted-foreground rounded-md px-2.5 py-1.5 break-words">
                <span className="sr-only">From </span>
                {f.from}
              </span>
              <ArrowRight className="text-muted-foreground size-4" aria-hidden />
              <span className="bg-primary-50 text-primary-700 rounded-md px-2.5 py-1.5 font-medium break-words">
                <span className="sr-only">To </span>
                {f.to}
              </span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-0.5 text-sm">
          <p className="break-words">“{c.reason}”</p>
          <p className="text-muted-foreground text-xs">
            Asked by {c.requested_by_name ?? "a removed user"},{" "}
            <time dateTime={c.created_at} title={formatDateTime(c.created_at)}>
              {ago(c.created_at)}
            </time>
          </p>
          {c.status === "outdated" ? (
            <p className="text-muted-foreground text-xs">
              The payment was changed, voided or deleted first. Ask for a new correction if it is still needed.
            </p>
          ) : (
            c.decided_at && (
              <p className="text-muted-foreground text-xs">
                {c.status_display} by {c.decided_by_name ?? "a removed user"}, {formatDateTime(c.decided_at)}
              </p>
            )
          )}
          {c.reject_reason && <p className="text-destructive text-xs break-words">Rejected: “{c.reject_reason}”</p>}
          {c.can_withdraw && (
            <p className="text-muted-foreground text-xs">You asked for this, so someone else has to decide it.</p>
          )}
        </div>
        {c.can_withdraw && (
          <Button
            size="sm"
            variant="outline"
            loading={acting === "withdraw"}
            disabled={busy}
            onClick={onWithdraw}
            aria-label={`Withdraw the correction for ${c.lead_name}`}
          >
            <Undo2 /> Withdraw
          </Button>
        )}
        {c.can_decide && (
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={onReject}
              aria-label={`Reject the correction for ${c.lead_name}`}
            >
              <X /> Reject
            </Button>
            <Button
              size="sm"
              variant="brand"
              loading={acting === "approve"}
              disabled={busy}
              onClick={onApprove}
              aria-label={`Approve the correction for ${c.lead_name}`}
            >
              <Check /> Approve
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}
