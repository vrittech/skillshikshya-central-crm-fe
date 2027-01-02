import { History, Hourglass } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  useDecidePaymentCorrection,
  useRequestPaymentCorrection,
} from "@/hooks/use-payment-changes";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatDateToNepalIso, formatDateTime, formatNPR, toNepalIso } from "@/lib/leads-format";
import { leadsService } from "@/services/leads.service";
import type {
  ApiEnrollment,
  ApiPaymentMethod,
} from "@/types/leads-api";
import type {
  ApiMyRejectedCorrection,
  ApiPaymentCorrectionRequest,
  ApiPaymentLatestCorrection,
  ApiPaymentPendingCorrection,
} from "@/types/payment-changes";
import { AccountChips } from "./payment-fields";

/** What the correction dialog and the row markers need to know about a payment. */
export interface CorrectionPayment {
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
  pending_correction?: ApiPaymentPendingCorrection | null;
  correction_count?: number;
  latest_correction?: ApiPaymentLatestCorrection | null;
  my_rejected_correction?: ApiMyRejectedCorrection | null;
  /** Present on the lead page; fetched in the dialog when opened from the ledger. */
  enrollment?: ApiEnrollment;
}

const round = (n: number) => Math.round(n * 100) / 100;
const amountText = (v: string | number) => String(Number(v));
/** The payment's time on the Nepal clock, as the datetime box shows it. */
const localTime = (iso: string) => (iso ? formatDateToNepalIso(new Date(iso)).slice(0, 16) : "");

/**
 * Ask for a correction to a payment's amount, date, account, reference or
 * notes, with a reason. Nothing on the payment changes until someone else
 * with the approval right approves the request.
 */
export function PaymentCorrectionDialog({
  open,
  onClose,
  payment,
}: {
  open: boolean;
  onClose: () => void;
  payment: CorrectionPayment;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        {open && <CorrectionForm payment={payment} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function CorrectionForm({ payment: p, onClose }: { payment: CorrectionPayment; onClose: () => void }) {
  const request = useRequestPaymentCorrection();
  const initial = useMemo(
    () => ({
      amount: amountText(p.amount),
      date: localTime(p.payment_date),
      reference: p.transaction_reference ?? "",
      notes: p.notes ?? "",
    }),
    [p.amount, p.payment_date, p.transaction_reference, p.notes],
  );
  const [amount, setAmount] = useState(initial.amount);
  const [date, setDate] = useState(initial.date);
  const [account, setAccount] = useState<number | null>(p.account ?? null);
  const [reference, setReference] = useState(initial.reference);
  const [notes, setNotes] = useState(initial.notes);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [topError, setTopError] = useState("");

  // Opened from the global Payments ledger the enrollment is not in hand, so
  // fetch it to check the amount with the same rule as the server.
  const enrollmentQ = useQuery({
    queryKey: ["lead", "enrollment", p.leadId, p.enrollmentId],
    queryFn: () => leadsService.enrollment(p.leadId, p.enrollmentId),
    enabled: p.enrollment == null,
  });
  const enrollment = p.enrollment ?? enrollmentQ.data;
  const loadingEnrollment = p.enrollment == null && enrollmentQ.isLoading;

  const initialAmount = Number(p.amount);
  const amountNum = Number(amount);
  const amountBad = amount.trim() === "" || !Number.isFinite(amountNum) || amountNum <= 0;
  const amountChanged =
    amount.trim() !== "" && Math.round(amountNum * 100) !== Math.round(initialAmount * 100);

  // Only what changed is sent. An unchanged account that was switched off is
  // not sent, so keeping it selected means "no change".
  const body: Omit<ApiPaymentCorrectionRequest, "reason"> = {};
  if (amountChanged && !amountBad) body.amount = amount.trim();
  if (date && date !== initial.date) body.payment_date = toNepalIso(date);
  if (account != null && account !== (p.account ?? null)) body.account = account;
  if (reference.trim() !== initial.reference.trim()) body.transaction_reference = reference.trim();
  if (notes.trim() !== initial.notes.trim()) body.notes = notes.trim();
  const changed = Object.keys(body).length > 0;
  const receiptChanges =
    p.status === "successful" &&
    (body.amount != null || body.payment_date != null || body.account != null);

  const clear = (key: string) => {
    setErrors((e) => ({ ...e, [key]: "" }));
    setTopError("");
  };

  /** The same amount/refund rules as payment_edits.check, checked before Save. */
  function clientFieldErrors(): Record<string, string> {
    const next: Record<string, string> = {};
    if (amountBad) next.amount = "Amount must be more than 0.";
    if (!date) next.payment_date = "Pick a date.";
    if (date && date !== initial.date) {
      const when = new Date(toNepalIso(date)).getTime();
      if (Number.isFinite(when) && when > Date.now() + 86_400_000) {
        next.payment_date = "The payment date is in the future. Check the date.";
      }
    }
    if (!amountBad && amountChanged && enrollment) {
      const remaining = Number(enrollment.remaining_amount ?? 0);
      const pending = Number(enrollment.pending_total ?? 0);
      // This payment's own amount comes back: a successful one is already
      // subtracted in remaining_amount, a pending one is inside pending_total.
      const room = Math.max(round(remaining + initialAmount - pending), 0);
      if (amountNum > room) {
        next.amount = `This is more than what is left to pay (${formatNPR(room)}). Check the amount.`;
      } else if (p.status === "successful") {
        const totalPaid = Number(enrollment.total_paid ?? 0);
        const refunds = Number(enrollment.refunds_total ?? 0);
        if (round(totalPaid - initialAmount + amountNum) < refunds) {
          next.amount = `The refunds (${formatNPR(refunds)}) would be more than what was paid. Check the amount.`;
        }
      }
    }
    if (!reason.trim()) next.reason = "Say why the payment needs correcting.";
    return next;
  }

  function submit() {
    setErrors({});
    setTopError("");
    const fields = clientFieldErrors();
    if (amountBad || !date) {
      setErrors(fields);
      return;
    }
    // Nothing changed is a form-level refusal, separate from field errors.
    if (!changed) {
      setErrors(fields);
      setTopError("Nothing changed. Change at least one value.");
      return;
    }
    if (Object.keys(fields).length > 0) {
      setErrors(fields);
      return;
    }
    request.mutate(
      {
        leadId: p.leadId,
        enrollmentId: p.enrollmentId,
        paymentId: p.id,
        body: { ...body, reason: reason.trim() },
      },
      {
        onSuccess: onClose,
        onError: (e) => {
          const server = fieldErrorsOf(e);
          const known = ["amount", "payment_date", "account", "transaction_reference", "notes", "reason"];
          const rest = Object.entries(server).filter(([k]) => !known.includes(k));
          setErrors(server);
          // Non-field refusals (already waiting, payment changed, nothing
          // changed) go on top; field errors sit under their inputs.
          if (rest.length > 0 || Object.keys(server).length === 0) {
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
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-2 sm:grid-cols-2">
        {topError && (
          <p
            role="alert"
            className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm sm:col-span-2"
          >
            {topError}
          </p>
        )}
        <div className="grid gap-2">
          <Label htmlFor="correction-amount">Amount</Label>
          <Input
            id="correction-amount"
            type="number"
            inputMode="decimal"
            min={0}
            value={amount}
            aria-invalid={!!(errors.amount || amountBad)}
            onChange={(e) => {
              setAmount(e.target.value);
              clear("amount");
            }}
          />
          {errors.amount ? (
            <p className="text-destructive text-xs">{errors.amount}</p>
          ) : amountBad ? (
            <p className="text-destructive text-xs">Amount must be more than 0.</p>
          ) : null}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="correction-date">Date</Label>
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
          <AccountChips
            value={account}
            onChange={(v) => {
              setAccount(v);
              clear("account");
            }}
            remember={false}
            keepUnavailable
            currentName={p.account_name}
          />
          {errors.account && <p className="text-destructive text-xs">{errors.account}</p>}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="correction-reference">Reference</Label>
          <Input
            id="correction-reference"
            placeholder="Transaction ID"
            value={reference}
            onChange={(e) => {
              setReference(e.target.value);
              clear("transaction_reference");
            }}
          />
          {errors.transaction_reference && (
            <p className="text-destructive text-xs">{errors.transaction_reference}</p>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="correction-notes">Note</Label>
          <Input
            id="correction-notes"
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              clear("notes");
            }}
          />
          {errors.notes && <p className="text-destructive text-xs">{errors.notes}</p>}
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="correction-reason" required>
            Reason
          </Label>
          <Textarea
            id="correction-reason"
            rows={2}
            placeholder="Why the payment needs correcting"
            value={reason}
            aria-invalid={!!errors.reason}
            onChange={(e) => {
              setReason(e.target.value);
              clear("reason");
            }}
          />
          {errors.reason && <p className="text-destructive text-xs">{errors.reason}</p>}
        </div>
        {receiptChanges && (
          <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-700 sm:col-span-2 dark:text-amber-300">
            The receipt will be cancelled and a new one sent to the student.
          </p>
        )}
        {!receiptChanges && changed && p.status === "successful" && (
          <p className="text-muted-foreground text-xs sm:col-span-2">
            Only the reference or note changes: the current receipt stays.
          </p>
        )}
        <p className="text-muted-foreground text-xs sm:col-span-2">
          Someone else with approval rights must approve this before the payment changes.
        </p>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="brand"
          loading={request.isPending}
          disabled={request.isPending || loadingEnrollment}
          onClick={submit}
        >
          Request correction
        </Button>
      </DialogFooter>
    </>
  );
}

/** Reject a waiting correction. The reason is required and shown to the requester. */
export function RejectCorrectionDialog({
  open,
  onClose,
  changeId,
  summary,
}: {
  open: boolean;
  onClose: () => void;
  changeId: number;
  summary: string[];
}) {
  const decide = useDecidePaymentCorrection();
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setReason("");
      setError("");
    }
  }, [open]);

  function submit() {
    if (!reason.trim()) {
      setError("Say why the correction is rejected.");
      return;
    }
    setError("");
    decide.mutate(
      { id: changeId, action: "reject", reason: reason.trim() },
      {
        onSuccess: onClose,
        onError: (e) => {
          const fields = fieldErrorsOf(e);
          setError(fields.reason || apiErrorMessage(e, "Could not reject the correction"));
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Reject correction?</DialogTitle>
          <DialogDescription>{summary.join("; ")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 py-2">
          <Label htmlFor="reject-correction-reason" required>
            Reason
          </Label>
          <Textarea
            id="reject-correction-reason"
            rows={2}
            value={reason}
            aria-invalid={!!error}
            onChange={(e) => {
              setReason(e.target.value);
              setError("");
            }}
            placeholder="Told to the person who asked"
          />
          {error && <p className="text-destructive text-xs">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Back
          </Button>
          <Button
            variant="destructive"
            loading={decide.isPending}
            disabled={decide.isPending}
            onClick={submit}
          >
            Reject correction
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The details of one waiting or applied correction, shown on tap/click. */
function CorrectionDetailsDialog({
  open,
  onClose,
  title,
  summary,
  reason,
  askedBy,
  decidedBy,
  decidedAt,
  count,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  summary: string[];
  reason: string;
  askedBy?: string | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
  count?: number;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2 py-1 text-sm">
          {summary.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p className="text-muted-foreground text-xs">“{reason}”</p>
          <p className="text-muted-foreground text-xs">
            {askedBy ? `Asked by ${askedBy}` : "Asked"}
            {decidedBy ? ` · ${decidedBy}` : ""}
            {decidedAt ? ` · ${formatDateTime(decidedAt)}` : ""}
          </p>
          {count != null && count > 1 && (
            <p className="text-muted-foreground text-xs">This payment has {count} corrections in total.</p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Beside a payment:
 * - "Correction waiting" while a request waits for someone else;
 * - the small "Corrected" marker when an approved correction changed it.
 * Hovering a marker shows a summary; tapping/clicking opens the details.
 */
export function PaymentCorrectionState({
  payment: p,
}: {
  payment: Pick<CorrectionPayment, "pending_correction" | "correction_count" | "latest_correction">;
}) {
  const [details, setDetails] = useState<"waiting" | "latest" | null>(null);
  const waiting = p.pending_correction ?? null;
  const latest = p.latest_correction ?? null;
  const count = p.correction_count ?? 0;
  if (!waiting && !latest && count === 0) return null;

  return (
    <>
      {waiting && (
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="cursor-pointer"
                onClick={() => setDetails("waiting")}
                aria-label="Correction waiting: see request"
              >
                <Badge
                  variant="secondary"
                  className="bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                >
                  <Hourglass className="size-3" /> Correction waiting
                </Badge>
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              {waiting.summary.map((line) => (
                <p key={line}>{line}</p>
              ))}
              <p className="mt-1 opacity-80">
                “{waiting.reason}”{waiting.requested_by_name ? ` — ${waiting.requested_by_name}` : ""}
              </p>
            </TooltipContent>
          </Tooltip>
        </>
      )}
      {latest && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className="cursor-pointer"
              onClick={() => setDetails("latest")}
              aria-label="Corrected: see latest correction"
            >
              <Badge
                variant="secondary"
                className="bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
              >
                <History className="size-3" /> Corrected
              </Badge>
            </button>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            {latest.summary.map((line) => (
              <p key={line}>{line}</p>
            ))}
            <p className="mt-1 opacity-80">“{latest.reason}”</p>
            <p className="opacity-80">
              {latest.requested_by_name ? `Asked by ${latest.requested_by_name}` : "Asked"}
              {latest.decided_by_name ? ` · Approved by ${latest.decided_by_name}` : ""}
            </p>
          </TooltipContent>
        </Tooltip>
      )}
      {waiting && (
        <CorrectionDetailsDialog
          open={details === "waiting"}
          onClose={() => setDetails(null)}
          title="Correction waiting"
          summary={waiting.summary}
          reason={waiting.reason}
          askedBy={waiting.requested_by_name}
          decidedAt={waiting.created_at}
        />
      )}
      {latest && (
        <CorrectionDetailsDialog
          open={details === "latest"}
          onClose={() => setDetails(null)}
          title="Latest correction"
          summary={latest.summary}
          reason={latest.reason}
          askedBy={latest.requested_by_name}
          decidedBy={latest.decided_by_name ? `Approved by ${latest.decided_by_name}` : null}
          decidedAt={latest.decided_at}
          count={count}
        />
      )}
    </>
  );
}

/** On a payment row: the signed-in requester's own rejected request and why. */
export function RejectedCorrectionNote({
  payment: p,
}: {
  payment: Pick<CorrectionPayment, "my_rejected_correction">;
}) {
  const rejected = p.my_rejected_correction;
  if (!rejected) return null;
  return (
    <div className="mt-1.5 rounded-md border border-red-200 bg-red-50/70 px-2.5 py-1.5 text-xs dark:border-red-900/50 dark:bg-red-950/30">
      <p className="text-destructive font-medium">Your correction request was rejected</p>
      {rejected.summary.length > 0 && (
        <p className="text-muted-foreground mt-0.5">{rejected.summary.join("; ")}</p>
      )}
      <p className="mt-0.5">
        <span className="text-muted-foreground">Reject reason:</span> “{rejected.reject_reason}”
        {rejected.decided_by_name ? ` — ${rejected.decided_by_name}` : ""}
        {rejected.decided_at ? ` · ${formatDateTime(rejected.decided_at)}` : ""}
      </p>
    </div>
  );
}
