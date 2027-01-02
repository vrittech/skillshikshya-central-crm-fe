import { CreditCard, Search } from "lucide-react";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ListPager } from "@/components/list-pager";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRole } from "@/context/role";
import { usePayments } from "@/hooks/use-billing";
import { formatDateTime, formatNPR } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { PaymentDialog } from "@/pages/leads/components/enrollment-dialogs";
import { PaymentActions } from "@/pages/leads/components/payment-actions";
import { PaymentEditState } from "@/pages/leads/components/payment-edit";
import { usePaymentChanges, usePaymentEditRights } from "@/hooks/use-payment-changes";
import { PaymentChangesTable } from "./payment-changes";
import { usePaymentAccounts } from "@/hooks/use-lead-config";
import type { ApiPaymentStatus } from "@/types/leads-api";

const STATUS_TONE: Record<string, string> = {
  successful: "bg-emerald-500/15 text-emerald-700",
  pending: "bg-amber-500/10 text-amber-600",
  failed: "bg-destructive/10 text-destructive",
  refunded: "bg-muted text-muted-foreground",
  voided: "bg-muted text-muted-foreground",
};

const STATUSES: ApiPaymentStatus[] = ["pending", "successful", "failed", "refunded", "voided"];

export default function PaymentsPage() {
  const navigate = useNavigate();
  const { can } = useRole();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ApiPaymentStatus | "all">("all");
  const [account, setAccount] = useState("all");
  const accountsQ = usePaymentAccounts();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [payOpen, setPayOpen] = useState(false);
  const editRights = usePaymentEditRights();
  // Payment editors can request corrections. Approvers get the inbox.
  const canEdit = can("payment.manage") || editRights.request;
  // Tabs: every payment, the edits waiting for my approval, the edits I asked for.
  const [params, setParams] = useSearchParams();
  const tabs = [
    "all",
    ...(editRights.approve ? ["corrections"] : []),
    ...(editRights.request ? ["mine"] : []),
  ];
  const requestedTab = params.get("tab") ?? "";
  const tab = requestedTab === "corrections" || tabs.includes(requestedTab) ? requestedTab : "all";
  const setTab = (v: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === "all") next.delete("tab");
        else next.set("tab", v);
        return next;
      },
      { replace: true },
    );
  const waitingQ = usePaymentChanges({ status: "pending", page_size: 1 }, editRights.approve);
  const waiting = waitingQ.data?.count ?? 0;
  // Successful total for the filters across every page, not just this one.
  const { rows, count, successfulTotal, isLoading } = usePayments({
    page,
    pageSize,
    search,
    status: status === "all" ? undefined : status,
    account: account === "all" ? undefined : Number(account),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Payments</h1>
        <p className="font-general-sans mt-1 leading-5 text-[#4a5565]">
          Payment ledger across all enrollments.
        </p>
      </div>

      {tabs.length > 1 && (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="all">All payments</TabsTrigger>
            {editRights.approve && (
              <TabsTrigger value="corrections">
                Payment corrections
                {waiting > 0 && (
                  <Badge variant="brand" className="ml-1 px-1.5 py-0 text-[10px]">
                    {waiting}
                  </Badge>
                )}
              </TabsTrigger>
            )}
            {editRights.request && <TabsTrigger value="mine">My edit requests</TabsTrigger>}
          </TabsList>
        </Tabs>
      )}

      {tab === "corrections" && editRights.approve && <PaymentChangesTable mode="approve" />}
      {params.get("tab") === "corrections" && !editRights.approve && (
        <p className="text-muted-foreground">You don’t have access to the correction approval inbox.</p>
      )}
      {tab === "mine" && <PaymentChangesTable mode="mine" />}

      {tab === "all" && (
      <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative max-w-sm min-w-[13rem] flex-1">
          <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
          <Input
            placeholder="Search by lead, course, or reference"
            className="pl-9"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v as ApiPaymentStatus | "all");
            setPage(1);
          }}
        >
          <SelectTrigger className="w-40">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={account}
          onValueChange={(v) => {
            setAccount(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-44">
            <SelectValue placeholder="All accounts" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All accounts</SelectItem>
            {(accountsQ.data?.results ?? []).map((a) => (
              <SelectItem key={a.id} value={String(a.id)}>
                {a.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="ml-auto flex items-center gap-3 text-right">
          <div>
            <p className="text-muted-foreground text-xs">Successful</p>
            <p className="text-lg font-semibold tabular-nums">
              {formatNPR(successfulTotal)}
            </p>
          </div>
          {can("payment.record") && (
            <Button aria-keyshortcuts="N" variant="brand" onClick={() => setPayOpen(true)}>
              <CreditCard /> Record payment
            </Button>
          )}
        </div>
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Lead</TableHead>
                <TableHead>Course</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Account</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Received by</TableHead>
                <TableHead>Date</TableHead>
                {canEdit && <TableHead className="w-16 text-right">Action</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={canEdit ? 9 : 8}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {!isLoading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={canEdit ? 9 : 8} className="py-14 text-center">
                    <CreditCard className="text-muted-foreground mx-auto size-8 opacity-40" />
                    <p className="text-muted-foreground mt-2 text-sm">No payments found.</p>
                  </TableCell>
                </TableRow>
              )}
              {rows.map((p) => (
                <TableRow
                  key={p.id}
                  className={cn(p.leadId && "cursor-pointer")}
                  onClick={() => p.leadId && navigate(`/leads/${p.leadId}`)}
                >
                  <TableCell className="font-semibold">{p.leadName}</TableCell>
                  <TableCell className="text-muted-foreground">{p.courseName || "—"}</TableCell>
                  <TableCell className="text-right tabular-nums font-medium">{formatNPR(p.amount)}</TableCell>
                  <TableCell>
                    {p.method.replace(/_/g, " ") || "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground font-mono text-xs">{p.reference || "—"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge
                        variant="secondary"
                        className={cn("capitalize", STATUS_TONE[p.status] ?? "bg-muted text-muted-foreground")}
                      >
                        {p.status}
                      </Badge>
                      {/* Its buttons and dialogs don't open the lead. */}
                      <span className="contents" onClick={(e) => e.stopPropagation()}>
                        <PaymentEditState
                          payment={{ id: Number(p.id), pending_change: p.pendingChange, edit_count: p.editCount, latest_rejection: p.latestRejection }}
                        />
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{p.receivedBy || "—"}</TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {formatDateTime(p.paidAt)}
                  </TableCell>
                  {canEdit && (
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      {p.leadId && p.enrollmentId && (
                        <div className="flex justify-end">
                          <PaymentActions
                            leadId={Number(p.leadId)}
                            enrollmentId={Number(p.enrollmentId)}
                            paymentId={Number(p.id)}
                            status={p.status}
                            amount={p.amount}
                            receiptNumber={p.receiptNumber}
                            accountId={p.accountId}
                            accountName={p.method}
                            edit={{
                              payment_date: p.paidAt,
                              transaction_reference: p.reference ?? null,
                              payment_method: p.paymentMethod,
                              pending_change: p.pendingChange,
                              edit_count: p.editCount,
                              latest_rejection: p.latestRejection,
                            }}
                          />
                        </div>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <ListPager
          page={page}
          pageSize={pageSize}
          count={count}
          noun="payments"
          onPage={setPage}
          onPageSize={(n) => {
            setPageSize(n);
            setPage(1);
          }}
        />
      </div>
      </>
      )}

      <PaymentDialog open={payOpen} onClose={() => setPayOpen(false)} allowLeadPick />
    </div>
  );
}
