import { FilePenLine, Loader2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ListPager } from "@/components/list-pager";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDecidePaymentChange, usePaymentChanges } from "@/hooks/use-payment-changes";
import { formatDateTime } from "@/lib/leads-format";
import { ChangeStatusBadge, RejectEditDialog } from "@/pages/leads/components/payment-edit";
import type { ApiPaymentChange, ApiPaymentChangeStatus } from "@/types/leads-api";

const TABS: { value: ApiPaymentChangeStatus | "outdated"; label: string }[] = [
  { value: "pending", label: "Waiting" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "outdated", label: "Outdated" },
];

function timeAgo(value: string) {
  const diff = Date.now() - new Date(value).getTime();
  const mins = Math.max(1, Math.floor(diff / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function Actions({ change }: { change: ApiPaymentChange }) {
  const decide = useDecidePaymentChange();
  const [rejecting, setRejecting] = useState(false);
  const approving = decide.isPending && decide.variables?.id === change.id && decide.variables.action === "approve";
  const rejectingNow = decide.isPending && decide.variables?.id === change.id && decide.variables.action === "reject";

  if (!change.can_decide) return <ChangeStatusBadge change={change} />;

  return (
    <div className="flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
      <Button
        size="sm"
        variant="outline"
        disabled={decide.isPending}
        onClick={() => setRejecting(true)}
      >
        {rejectingNow ? <Loader2 className="size-4 animate-spin" /> : null}
        Reject
      </Button>
      <Button
        size="sm"
        variant="brand"
        disabled={decide.isPending}
        onClick={() => decide.mutate({ id: change.id, action: "approve" })}
      >
        {approving ? <Loader2 className="size-4 animate-spin" /> : null}
        Approve
      </Button>
      <RejectEditDialog
        open={rejecting}
        onClose={() => setRejecting(false)}
        changeId={change.id}
        summary={change.summary}
      />
    </div>
  );
}

export default function PaymentCorrectionsPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<(typeof TABS)[number]["value"]>("pending");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const q = usePaymentChanges({ status: tab as ApiPaymentChangeStatus, page, page_size: pageSize });
  const rows = q.data?.results ?? [];
  const cols = 7;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Payment corrections</h1>
        <p className="font-general-sans mt-1 leading-5 text-[#4a5565] dark:text-muted-foreground">
          Review requested payment corrections before they are applied.
        </p>
      </div>

      <Tabs value={tab} onValueChange={(v) => { setTab(v as typeof tab); setPage(1); }}>
        <TabsList className="flex w-full flex-wrap justify-start">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Change</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Asked by</TableHead>
                <TableHead>When</TableHead>
                <TableHead className="w-40 text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {q.isLoading &&
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={cols}><Skeleton className="h-6 w-full" /></TableCell>
                  </TableRow>
                ))}

              {q.isError && !q.isLoading && (
                <TableRow>
                  <TableCell colSpan={cols} className="py-14 text-center">
                    <p className="text-destructive text-sm">Could not load payment corrections.</p>
                  </TableCell>
                </TableRow>
              )}

              {!q.isLoading && !q.isError && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={cols} className="py-14 text-center">
                    <FilePenLine className="text-muted-foreground mx-auto size-8 opacity-40" />
                    <p className="text-muted-foreground mt-2 text-sm">No {tab} corrections.</p>
                  </TableCell>
                </TableRow>
              )}

              {rows.map((c) => (
                <TableRow
                  key={c.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/leads/${c.lead}?enrollment=${c.enrollment}`)}
                >
                  <TableCell className="font-semibold">
                    <Link
                      to={`/leads/${c.lead}?enrollment=${c.enrollment}`}
                      className="underline-offset-2 hover:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {c.lead_name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{c.course_name || "—"}</TableCell>
                  <TableCell className="text-sm">
                    {c.summary.map((s) => (
                      <p key={s}>{s}</p>
                    ))}
                  </TableCell>
                  <TableCell className="text-muted-foreground max-w-64 text-sm">
                    <p className="line-clamp-2 whitespace-normal">{c.reason}</p>
                    {c.status === "rejected" && c.reject_reason && (
                      <p className="text-destructive mt-0.5 text-xs">Rejected: {c.reject_reason}</p>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    <p>{c.requested_by_name || "—"}</p>
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap text-sm">
                    <span title={formatDateTime(c.created_at)}>{timeAgo(c.created_at)}</span>
                  </TableCell>
                  <TableCell>
                    <Actions change={c} />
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
          noun="corrections"
          onPage={setPage}
          onPageSize={(n) => { setPageSize(n); setPage(1); }}
        />
      </div>
    </div>
  );
}
