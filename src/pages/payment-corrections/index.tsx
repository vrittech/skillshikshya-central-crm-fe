import { Check, Hourglass, Undo2, X } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ListPager } from "@/components/list-pager";
import { ReasonDialog } from "@/components/reason-dialog";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/auth";
import { useDecidePaymentChange, usePaymentChanges } from "@/hooks/use-payment-changes";
import { apiErrorMessage } from "@/lib/api";
import { formatDateTime, timeAgo } from "@/lib/leads-format";
import { ChangeDiff } from "@/pages/leads/components/payment-correction";
import type { PaymentChangeRequest, PaymentChangeStatus } from "@/types/payment-changes";

const TABS: { status: PaymentChangeStatus; label: string; empty: string }[] = [
  { status: "pending", label: "Waiting", empty: "Nothing is waiting for approval." },
  { status: "approved", label: "Approved", empty: "No approved corrections yet." },
  { status: "rejected", label: "Rejected", empty: "No rejected corrections." },
  { status: "outdated", label: "Outdated", empty: "No outdated corrections." },
];

/** The corrections staff ask for, to approve or reject. Opened with the approve right. */
export default function PaymentCorrectionsPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.status === params.get("tab")) ?? TABS[0];
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const list = usePaymentChanges({ status: tab.status, page, page_size: pageSize });
  const rows = list.data?.results ?? [];
  const count = list.data?.count ?? 0;

  // Deciding the last row of a page empties it: step back to one with rows.
  const lastPage = Math.max(1, Math.ceil(count / pageSize));
  if (list.data && !list.isPlaceholderData && page > lastPage) setPage(lastPage);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Payment corrections</h1>
        <p className="text-muted-foreground font-general-sans mt-1 leading-5">
          One person asks for a correction, another approves it.
        </p>
      </div>

      <Tabs
        value={tab.status}
        onValueChange={(status) => {
          setPage(1);
          setParams(status === "pending" ? {} : { tab: status }, { replace: true });
        }}
      >
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.status} value={t.status}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {list.isPending ? (
        <div className="space-y-3" aria-label="Loading corrections">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-lg" />
          ))}
        </div>
      ) : list.isError ? (
        <ErrorState
          title="Couldn't load the corrections."
          description={apiErrorMessage(list.error, "Check your connection and try again.")}
          onRetry={() => void list.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyState icon={<Hourglass />} title={tab.empty} />
      ) : (
        <div className="bg-card overflow-hidden rounded-lg border">
          <ul className="divide-border divide-y">
            {rows.map((change) => (
              <CorrectionRow key={change.id} change={change} />
            ))}
          </ul>
          <ListPager
            page={page}
            pageSize={pageSize}
            count={count}
            noun="corrections"
            onPage={setPage}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </div>
      )}
    </div>
  );
}

function CorrectionRow({ change: c }: { change: PaymentChangeRequest }) {
  return (
    <li className="flex flex-col gap-4 p-4 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0 space-y-2">
        <p className="text-sm">
          <Link to={`/leads/${c.lead}`} className="font-semibold hover:underline">
            {c.lead_name}
          </Link>
          <span className="text-muted-foreground"> · {c.course_name}</span>
        </p>
        <ChangeDiff diff={c.diff} />
        <p className="text-sm break-words">“{c.reason}”</p>
        <p className="text-muted-foreground text-xs">
          Asked by {c.requested_by_name ?? "a deleted user"} ·{" "}
          <time dateTime={c.created_at} title={formatDateTime(c.created_at)}>
            {agoText(c.created_at)}
          </time>
        </p>
        {c.decided_at && (
          <p className="text-muted-foreground text-xs">
            {c.status_display}
            {/* A request goes outdated by itself: nobody decided it. */}
            {c.status !== "outdated" && ` by ${c.decided_by_name ?? "a deleted user"}`} · {formatDateTime(c.decided_at)}
          </p>
        )}
        {c.reject_reason && <p className="text-destructive text-sm break-words">“{c.reject_reason}”</p>}
        {c.status === "outdated" && (
          <p className="text-muted-foreground text-xs">
            The payment {c.payment == null ? "was deleted" : "changed after this was asked"}, so nothing was applied.
          </p>
        )}
      </div>
      {c.status === "pending" && <Decide change={c} />}
    </li>
  );
}

/** "just now", "12m ago". */
function agoText(iso: string) {
  const ago = timeAgo(iso);
  return ago === "just now" ? ago : `${ago} ago`;
}

/** Approve and Reject, or Withdraw on my own: nobody decides their own request. */
function Decide({ change: c }: { change: PaymentChangeRequest }) {
  const { user } = useAuth();
  const decide = useDecidePaymentChange();
  const [rejecting, setRejecting] = useState(false);
  const running = decide.isPending ? decide.variables.action : null;

  if (c.requested_by === user?.id) {
    return (
      <div className="flex shrink-0 flex-col gap-2 md:max-w-56 md:items-end md:text-right">
        <p className="text-muted-foreground text-xs">You asked for this, so someone else has to approve it.</p>
        <Button
          variant="outline"
          size="sm"
          className="w-fit"
          loading={running === "cancel"}
          onClick={() => decide.mutate({ id: c.id, action: "cancel" })}
        >
          <Undo2 /> Withdraw
        </Button>
      </div>
    );
  }

  return (
    <div className="flex shrink-0 gap-2">
      <Button variant="outline" size="sm" disabled={decide.isPending} onClick={() => setRejecting(true)}>
        <X /> Reject
      </Button>
      <Button
        variant="brand"
        size="sm"
        disabled={decide.isPending}
        loading={running === "approve"}
        onClick={() => decide.mutate({ id: c.id, action: "approve" })}
      >
        <Check /> Approve
      </Button>
      <ReasonDialog
        open={rejecting}
        onClose={() => setRejecting(false)}
        title="Reject correction"
        description={`${c.lead_name} · ${c.requested_by_name ?? "The person who asked"} will see your reason.`}
        confirmLabel="Reject"
        destructive
        pending={running === "reject"}
        onConfirm={(reason) =>
          decide.mutate({ id: c.id, action: "reject", reason }, { onSuccess: () => setRejecting(false) })
        }
      />
    </div>
  );
}
