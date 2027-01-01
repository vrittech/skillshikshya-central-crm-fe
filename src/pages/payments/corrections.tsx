import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Loader2, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/auth";
import {
  useApprovePaymentCorrection,
  usePaymentCorrections,
  useRejectPaymentCorrection,
} from "@/hooks/use-payment-corrections";
import type {
  PaymentChangeFields,
  PaymentChangeRequest,
  PaymentChangeStatus,
} from "@/types/payment-changes";

const STATUS_TABS: { value: PaymentChangeStatus; label: string }[] = [
  { value: "pending", label: "Waiting" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "outdated", label: "Outdated" },
];

function formatNPR(value: number): string {
  return `NPR ${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function formatFieldValue(field: string, value: unknown): string {
  if (value == null || value === "") return "—";
  if (field === "amount") return formatNPR(Number(value));
  if (field === "payment_date") return new Date(String(value)).toLocaleString();
  return String(value);
}

const FIELD_LABELS: Record<string, string> = {
  amount: "Amount",
  payment_date: "Date",
  account_id: "Account",
  transaction_reference: "Reference",
  notes: "Notes",
};

export default function PaymentCorrectionsPage() {
  const { hasPerm } = useAuth();
  const canApprove = hasPerm("lead.approve_paymentchangerequest");

  const [status, setStatus] = useState<PaymentChangeStatus>("pending");
  const [rejectTarget, setRejectTarget] = useState<PaymentChangeRequest | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [decidingId, setDecidingId] = useState<number | null>(null);

  const query = usePaymentCorrections(status, canApprove);
  const approveMut = useApprovePaymentCorrection();
  const rejectMut = useRejectPaymentCorrection();

  if (!canApprove) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <ShieldAlert className="text-muted-foreground h-10 w-10" />
        <h1 className="text-lg font-semibold">No access</h1>
        <p className="text-muted-foreground max-w-md text-sm">
          You don&apos;t have permission to view or decide payment correction requests.
        </p>
      </div>
    );
  }

  const items = query.data?.results ?? [];

  const handleApprove = async (req: PaymentChangeRequest) => {
    setDecidingId(req.id);
    try {
      await approveMut.mutateAsync(req.id);
      toast.success("Payment correction approved.");
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        "Could not approve correction.";
      toast.error(msg);
    } finally {
      setDecidingId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget || !rejectReason.trim()) return;
    setDecidingId(rejectTarget.id);
    try {
      await rejectMut.mutateAsync({ id: rejectTarget.id, reason: rejectReason.trim() });
      toast.success("Payment correction rejected.");
      setRejectTarget(null);
      setRejectReason("");
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        "Could not reject correction.";
      toast.error(msg);
    } finally {
      setDecidingId(null);
    }
  };

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Payment corrections</h1>
          <p className="text-muted-foreground text-sm">
            Review requested changes to recorded payments before they are applied.
          </p>
        </div>
      </div>

      <Tabs value={status} onValueChange={(v) => setStatus(v as PaymentChangeStatus)}>
        <TabsList className="flex-wrap">
          {STATUS_TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {query.isLoading && (
        <div className="text-muted-foreground flex items-center gap-2 py-8 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading correction requests...
        </div>
      )}

      {query.isError && (
        <Card>
          <CardContent className="text-destructive py-6 text-sm">
            Failed to load payment correction requests.
          </CardContent>
        </Card>
      )}

      {!query.isLoading && !query.isError && items.length === 0 && (
        <Card>
          <CardContent className="text-muted-foreground py-8 text-center text-sm">
            No {status === "pending" ? "waiting" : status} payment correction requests.
          </CardContent>
        </Card>
      )}

      <div className="grid gap-3">
        {items.map((req) => {
          const isBusy = decidingId === req.id;
          const changedKeys = Object.keys(req.changes) as (keyof PaymentChangeFields)[];
          return (
            <Card key={req.id}>
              <CardHeader className="pb-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <CardTitle className="text-base">
                      <Link
                        to={`/leads/${req.student_id}`}
                        className="hover:underline"
                      >
                        {req.student_name ?? `Lead #${req.student_id}`}
                      </Link>
                      {req.course_name && (
                        <span className="text-muted-foreground font-normal">
                          {" "}
                          · {req.course_name}
                        </span>
                      )}
                    </CardTitle>
                    <p className="text-muted-foreground text-xs">
                      Asked by {req.requested_by_name ?? "Unknown"} ·{" "}
                      {new Date(req.created_at).toLocaleString()}
                    </p>
                  </div>
                  {req.status === "pending" && (
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleApprove(req)}
                      >
                        {isBusy ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectTarget(req);
                          setRejectReason("");
                        }}
                      >
                        <X className="mr-1.5 h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="bg-muted/50 space-y-1 rounded-md p-2.5">
                  {changedKeys.map((key) => {
                    const k = String(key);
                    return (
                      <div key={k} className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                        <span className="font-medium">{FIELD_LABELS[k] ?? k}:</span>
                        <span className="text-muted-foreground line-through">
                          {formatFieldValue(k, req.snapshot[key])}
                        </span>
                        <span>→</span>
                        <span className="font-medium">
                          {formatFieldValue(k, req.changes[key])}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-muted-foreground text-xs">
                  <span className="text-foreground font-medium">Reason:</span> {req.reason}
                </p>
                {req.status === "rejected" && req.reject_reason && (
                  <p className="text-destructive text-xs">
                    <span className="font-medium">Rejected:</span> {req.reject_reason}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={!!rejectTarget} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject payment correction</DialogTitle>
            <DialogDescription>
              Give a reason so the requester knows why this correction was rejected.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 py-2">
            <Label htmlFor="reject-reason" required>
              Reason
            </Label>
            <Input
              id="reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Why is this being rejected?"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!rejectReason.trim() || decidingId === rejectTarget?.id}
              onClick={handleReject}
            >
              {decidingId === rejectTarget?.id && (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              )}
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
