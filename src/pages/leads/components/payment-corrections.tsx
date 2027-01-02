import { CheckCheck, History, Hourglass, X } from "lucide-react";
import { useMemo, useState } from "react";
import { ReasonDialog } from "@/components/reason-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/context/auth";
import { useLeadEnrollments } from "@/hooks/use-leads";
import {
  useDecidePaymentCorrection,
  usePaymentCorrectionRights,
  usePaymentCorrections,
  useRequestPaymentCorrection,
} from "@/hooks/use-payment-changes";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatDateTime, formatDateToNepalIso, formatNPR, toNepalIso } from "@/lib/leads-format";
import { correctionSummary, waitingCorrection } from "@/lib/payment-corrections";
import { cn } from "@/lib/utils";
import type {
  ApiPaymentCorrectionRequest,
  ApiPaymentCorrectionStatus,
  ApiPaymentMethod,
  ApiPaymentPendingChange,
} from "@/types/leads-api";
import { AccountChips } from "./payment-fields";

/** What the correction dialog and row badges need to know about a payment. */
export interface CorrectablePayment {
  id: number;
  leadId: number;
  enrollmentId: number;
  status: string;
  amount: string | number;
  payment_date: string;
  account?: number | null;
  account_name?: string;
  transaction_reference?: string | null;
  notes?: string | null;
  payment_method?: ApiPaymentMethod | null;
  correction_waiting?: boolean;
  pending_correction?: ApiPaymentCorrectionRequest | null;
  latest_correction?: ApiPaymentCorrectionRequest | null;
  corrected?: boolean;
  correction_count?: number;
  pending_change?: ApiPaymentPendingChange | null;
  edit_count?: number;
}

const amountText = (v: string | number) => String(Number(v));
const localTime = (iso: string) => (iso ? formatDateToNepalIso(new Date(iso)).slice(0, 16) : "");
const round = (n: number) => Math.round(n * 100) / 100;

export function RequestCorrectionDialog({
  open,
  onClose,
  payment,
}: {
  open: boolean;
  onClose: () => void;
  payment: CorrectablePayment;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-lg overflow-y-auto">
        {open && <RequestForm payment={payment} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function RequestForm({ payment: p, onClose }: { payment: CorrectablePayment; onClose: () => void }) {
  const request = useRequestPaymentCorrection();
  const enrollmentsQ = useLeadEnrollments(p.leadId);
  const enrollment = enrollmentsQ.enrollments.find((e) => e.id === p.enrollmentId);
  const online = p.payment_method === "fonepay";

  const initial = useMemo(
    () => ({
      amount: amountText(p.amount),
      date: localTime(p.payment_date),
      account: p.account ?? null,
      reference: p.transaction_reference ?? "",
      notes: p.notes ?? "",
    }),
    [p.account, p.amount, p.notes, p.payment_date, p.transaction_reference],
  );
  const [amount, setAmount] = useState(initial.amount);
  const [date, setDate] = useState(initial.date);
  const [account, setAccount] = useState<number | null>(initial.account);
  const [reference, setReference] = useState(initial.reference);
  const [notes, setNotes] = useState(initial.notes);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [topError, setTopError] = useState("");

  const changed =
    Number(amount) !== Number(initial.amount) ||
    date !== initial.date ||
    (account != null && account !== initial.account) ||
    reference.trim() !== initial.reference.trim() ||
    notes.trim() !== initial.notes.trim();

  // The current payment is counted back in: remaining - other pending + current.
  const maxAmount = enrollment
    ? round(
        Number(enrollment.remaining_amount) -
          Number(enrollment.pending_total ?? 0) +
          Number(p.amount),
      )
    : null;
  const amountNumber = Number(amount);
  const amountError =
    errors.amount ||
    (amount.trim() === "" || !(amountNumber > 0)
      ? "Amount must be more than 0."
      : maxAmount != null && amountNumber > maxAmount
        ? `More than can be taken for this payment (${formatNPR(Math.max(maxAmount, 0))}).`
        : "");

  const clear = (key: string) => {
    setErrors((e) => ({ ...e, [key]: "" }));
    setTopError("");
  };

  function submit() {
    setErrors({});
    setTopError("");
    if (!changed) {
      setTopError("Nothing changed. Change at least one field before asking for a correction.");
      return;
    }
    if (!reason.trim()) {
      setErrors({ reason: "Give a reason for the correction." });
      return;
    }
    if (amountError) return;
    request.mutate(
      {
        leadId: p.leadId,
        enrollmentId: p.enrollmentId,
        paymentId: p.id,
        body: {
          amount: amount.trim(),
          payment_date: toNepalIso(date),
          account: account ?? initial.account,
          transaction_reference: reference.trim(),
          ...(p.notes !== undefined ? { notes: notes.trim() } : {}),
          reason: reason.trim(),
        },
      },
      {
        onSuccess: onClose,
        onError: (e) => {
          const fields = fieldErrorsOf(e);
          const known = ["amount", "payment_date", "account", "transaction_reference", "notes", "reason"];
          const rest = Object.entries(fields).filter(([k]) => !known.includes(k));
          setErrors(fields);
          if (rest.length > 0 || Object.keys(fields).length === 0) {
            setTopError(rest.map(([, v]) => v).join(" ") || apiErrorMessage(e, "Could not request the correction"));
          }
        },
      },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Request correction</DialogTitle>
        <DialogDescription>
          {formatNPR(Number(p.amount))}
          {p.account_name ? ` · ${p.account_name}` : ""} · {formatDateTime(p.payment_date)}
          {" · Someone else needs to approve it."}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-2 sm:grid-cols-2">
        {topError && (
          <p role="alert" className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm sm:col-span-2">
            {topError}
          </p>
        )}
        <div className="grid gap-2">
          <Label htmlFor="correction-amount" required>
            Amount
          </Label>
          <Input
            id="correction-amount"
            type="number"
            inputMode="decimal"
            min={0}
            value={amount}
            disabled={online}
            aria-invalid={!!amountError}
            onChange={(e) => {
              setAmount(e.target.value);
              clear("amount");
            }}
          />
          {amountError ? (
            <p className="text-destructive text-xs">{amountError}</p>
          ) : online ? (
            <p className="text-muted-foreground text-xs">Paid online (Fonepay): the amount stays.</p>
          ) : maxAmount != null ? (
            <p className="text-muted-foreground text-xs">Up to {formatNPR(Math.max(maxAmount, 0))} for this payment.</p>
          ) : null}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="correction-date" required>
            Date
          </Label>
          <Input
            id="correction-date"
            type="datetime-local"
            value={date}
            aria-invalid={!!errors.payment_date}
            onChange={(e) => {
              setDate(e.target.value);
              clear("payment_date");
            }}
          />
          {errors.payment_date && <p className="text-destructive text-xs">{errors.payment_date}</p>}
        </div>
        <div className="grid gap-2 sm:col-span-2">
          {online ? (
            <>
              <Label>Account</Label>
              <p className="text-muted-foreground text-sm">{p.account_name || "—"} (paid online: the account stays)</p>
            </>
          ) : (
            <AccountChips
              value={account}
              onChange={(v) => {
                setAccount(v);
                clear("account");
              }}
              remember={false}
            />
          )}
          {errors.account && <p className="text-destructive text-xs">{errors.account}</p>}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="correction-reference">Reference</Label>
          <Input
            id="correction-reference"
            placeholder="Transaction ID"
            value={reference}
            aria-invalid={!!errors.transaction_reference}
            onChange={(e) => {
              setReference(e.target.value);
              clear("transaction_reference");
            }}
          />
          {errors.transaction_reference && (
            <p className="text-destructive text-xs">{errors.transaction_reference}</p>
          )}
        </div>
        {p.notes !== undefined && (
        <div className="grid gap-2">
          <Label htmlFor="correction-notes">Notes</Label>
          <Input
            id="correction-notes"
            value={notes}
            aria-invalid={!!errors.notes}
            onChange={(e) => {
              setNotes(e.target.value);
              clear("notes");
            }}
          />
          {errors.notes && <p className="text-destructive text-xs">{errors.notes}</p>}
        </div>
        )}
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="correction-reason" required>
            Reason
          </Label>
          <Textarea
            id="correction-reason"
            rows={2}
            placeholder="Why this payment needs correcting"
            value={reason}
            aria-invalid={!!errors.reason}
            onChange={(e) => {
              setReason(e.target.value);
              clear("reason");
            }}
          />
          {errors.reason && <p className="text-destructive text-xs">{errors.reason}</p>}
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={request.isPending}>
          Cancel
        </Button>
        <Button
          variant="brand"
          loading={request.isPending}
          disabled={request.isPending || !!amountError || !date}
          onClick={submit}
        >
          Request correction
        </Button>
      </DialogFooter>
    </>
  );
}

export function RejectCorrectionDialog({
  open,
  onClose,
  correction,
}: {
  open: boolean;
  onClose: () => void;
  correction: ApiPaymentCorrectionRequest | null;
}) {
  const decide = useDecidePaymentCorrection();
  return (
    <ReasonDialog
      open={open && correction != null}
      onClose={onClose}
      title="Reject correction"
      description={correction ? correctionSummary(correction).join("; ") : undefined}
      confirmLabel="Reject correction"
      destructive
      pending={decide.isPending}
      onConfirm={(reason) =>
        correction &&
        decide.mutate({ id: correction.id, action: "reject", reason }, { onSuccess: onClose })
      }
    />
  );
}

const STATUS_TONE: Record<ApiPaymentCorrectionStatus, string> = {
  pending: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  approved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  rejected: "bg-destructive/10 text-destructive",
  outdated: "bg-muted text-muted-foreground",
  withdrawn: "bg-muted text-muted-foreground",
};

const STATUS_LABEL: Record<ApiPaymentCorrectionStatus, string> = {
  pending: "Waiting",
  approved: "Approved",
  rejected: "Rejected",
  outdated: "Outdated",
  withdrawn: "Withdrawn",
};

export function CorrectionStatusBadge({
  correction,
}: {
  correction: Pick<ApiPaymentCorrectionRequest, "status" | "status_display">;
}) {
  return (
    <Badge variant="secondary" className={STATUS_TONE[correction.status]}>
      {correction.status_display || STATUS_LABEL[correction.status]}
    </Badge>
  );
}

/**
 * Beside a payment: Correction waiting, Corrected, or the requester's latest
 * rejected correction. Tapping Corrected/rejected opens the detail.
 */
export function PaymentCorrectionState({ payment: p }: { payment: CorrectablePayment }) {
  const { user } = useAuth();
  const [historyOpen, setHistoryOpen] = useState(false);
  const waiting = waitingCorrection(p);
  const latest = p.latest_correction ?? null;
  const corrected = p.corrected || (p.correction_count ?? p.edit_count ?? 0) > 0 || latest?.status === "approved";
  const rejectedMine =
    latest?.status === "rejected" && latest.requested_by != null && latest.requested_by === user?.id
      ? latest
      : null;

  if (!waiting && !p.correction_waiting && !corrected && !rejectedMine) return null;

  return (
    <>
      {(waiting || p.correction_waiting) && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge
              variant="secondary"
              className="cursor-default bg-amber-500/10 text-amber-700 dark:text-amber-300"
            >
              <Hourglass className="size-3" /> Correction waiting
            </Badge>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            {waiting ? (
              <>
                {"before" in waiting && waiting.before
                  ? correctionSummary(waiting as ApiPaymentCorrectionRequest).map((s) => <p key={s}>{s}</p>)
                  : waiting.summary?.map((s) => <p key={s}>{s}</p>)}
                <p className="mt-1 opacity-80">
                  “{waiting.reason}”{waiting.requested_by_name ? ` — ${waiting.requested_by_name}` : ""}
                </p>
              </>
            ) : (
              <p>A correction is waiting for approval.</p>
            )}
          </TooltipContent>
        </Tooltip>
      )}
      {corrected && (
        <button type="button" onClick={() => setHistoryOpen(true)} title="See the latest correction">
          <Badge variant="secondary" className="hover:bg-muted cursor-pointer">
            <CheckCheck className="size-3" /> Corrected
          </Badge>
        </button>
      )}
      {rejectedMine && (
        <button type="button" onClick={() => setHistoryOpen(true)} title="See why it was rejected">
          <Badge variant="secondary" className="bg-destructive/10 text-destructive cursor-pointer">
            <X className="size-3" /> Correction rejected
          </Badge>
        </button>
      )}
      <PaymentCorrectionsDialog payment={p} open={historyOpen} onClose={() => setHistoryOpen(false)} />
    </>
  );
}

export function PaymentCorrectionsDialog({
  payment,
  open,
  onClose,
}: {
  payment: CorrectablePayment;
  open: boolean;
  onClose: () => void;
}) {
  const rights = usePaymentCorrectionRights();
  const q = usePaymentCorrections({ payment: payment.id, page_size: 50 }, open && rights.approve);
  const fetched = q.data?.results ?? [];
  const rows = fetched.length
    ? fetched
    : payment.latest_correction
      ? [payment.latest_correction]
      : [];
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="size-5" /> Payment corrections
          </DialogTitle>
        </DialogHeader>
        {q.isLoading && rights.approve ? (
          <Skeleton className="h-20 w-full" />
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground py-4 text-sm">No correction detail is available.</p>
        ) : (
          <ul className="divide-border divide-y">
            {rows.map((c) => (
              <li key={c.id} className="space-y-1 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CorrectionStatusBadge correction={c} />
                  <span className="text-muted-foreground text-xs">
                    {formatDateTime(c.created_at)}
                    {c.requested_by_name ? ` · asked by ${c.requested_by_name}` : ""}
                  </span>
                </div>
                {correctionSummary(c).map((s) => (
                  <p key={s} className="text-sm">
                    {s}
                  </p>
                ))}
                <p className="text-muted-foreground text-xs">Reason: “{c.reason}”</p>
                {c.decided_by_name && c.status !== "pending" && (
                  <p className="text-muted-foreground text-xs">
                    {STATUS_LABEL[c.status]} by {c.decided_by_name}
                    {c.decided_at ? `, ${formatDateTime(c.decided_at)}` : ""}
                  </p>
                )}
                {c.status === "rejected" && c.reject_reason && (
                  <p className={cn("text-destructive text-xs")}>Reject reason: “{c.reject_reason}”</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
