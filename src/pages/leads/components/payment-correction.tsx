import { BadgeCheck, Hourglass, X } from "lucide-react";
import { useMemo, useState } from "react";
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
import { useRequestPaymentChange } from "@/hooks/use-payment-changes";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatDateTime, formatDateToNepalIso, formatNPR, roundMoney, toNepalIso } from "@/lib/leads-format";
import type {
  ApiPaymentChangeStatus,
  ApiPaymentCorrectionBody,
  ApiPaymentCorrectionBrief,
  CorrectionMoney,
} from "@/types/payment-changes";

export type { CorrectionMoney };
import type { ApiPaymentMethod } from "@/types/leads-api";
import { AccountChips } from "./payment-fields";

/** What the correction dialog and the row markers need to know about a payment. */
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
  /** undefined: the list doesn't carry it, so the dialog doesn't offer it. */
  notes?: string | null;
  payment_method?: ApiPaymentMethod | null;
  pending_change?: number | null;
  pending_change_mine?: boolean;
  latest_correction?: ApiPaymentCorrectionBrief | null;
  my_rejected_change?: ApiPaymentCorrectionBrief | null;
}

const amountText = (v: string | number) => String(Number(v));
/** The payment's time on the Nepal clock, as the datetime box shows it. */
const localTime = (iso: string) => (iso ? formatDateToNepalIso(new Date(iso)).slice(0, 16) : "");

/**
 * The same rule as services.payment_refusal(leave_out=this payment) and the
 * refunds check in payment_changes.check_changes: what is left, plus a
 * successful payment's own amount (it counts as paid back), less every other
 * pending payment; and the paid total after the change must still cover the
 * refunds already given.
 */
function availableFor(p: CorrectablePayment, money: CorrectionMoney, amount: string) {
  if (!(Number(amount) > 0)) return "Amount must be more than 0.";
  const remaining = Number(money.remaining_amount);
  const pending = Number(money.pending_total ?? 0);
  const ownPaid = p.status === "successful" ? Number(p.amount) : 0;
  const ownPending = p.status === "pending" ? Number(p.amount) : 0;
  const left = roundMoney(remaining + ownPaid - (pending - ownPending));
  if (left <= 0) return "Nothing is left to pay on this enrollment.";
  if (Number(amount) > left) {
    return `This is more than what is left to pay (${formatNPR(left)}). Check the amount.`;
  }
  if (p.status === "successful" && money.total_paid != null && money.refunds_total != null) {
    const refunds = Number(money.refunds_total);
    const paidAfter = roundMoney(Number(money.total_paid) - Number(p.amount) + Number(amount));
    if (paidAfter < refunds) {
      return `The refunds (${formatNPR(refunds)}) would be more than what was paid. Check the amount.`;
    }
  }
  return null;
}

/** Ask for a correction of one payment. Someone else approves or rejects it. */
export function PaymentCorrectionDialog({
  open,
  onClose,
  payment: p,
  money,
}: {
  open: boolean;
  onClose: () => void;
  payment: CorrectablePayment;
  money?: CorrectionMoney;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">{open && <CorrectionForm payment={p} money={money} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function CorrectionForm({
  payment: p,
  money,
  onClose,
}: {
  payment: CorrectablePayment;
  money?: CorrectionMoney;
  onClose: () => void;
}) {
  const request = useRequestPaymentChange();
  // A Fonepay payment keeps its amount and account.
  const online = p.payment_method === "fonepay";
  const knowsNotes = p.notes !== undefined;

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

  // Only what changed is sent. An account that was switched off can't be
  // picked, so a cleared pick means "no change".
  const body: Omit<ApiPaymentCorrectionBody, "reason"> = {};
  if (!online && amount.trim() !== "" && Number(amount) !== Number(initial.amount)) body.amount = amount.trim();
  if (date && date !== initial.date) body.payment_date = toNepalIso(date);
  if (!online && account != null && account !== (p.account ?? null)) body.account = account;
  if (reference.trim() !== initial.reference.trim()) body.transaction_reference = reference.trim();
  if (knowsNotes && notes.trim() !== initial.notes.trim()) body.notes = notes.trim();
  const changed = Object.keys(body).length > 0;
  const amountBad = amount.trim() === "" || !(Number(amount) > 0);
  const amountError =
    body.amount != null && money ? availableFor(p, money, body.amount) : amountBad ? "Amount must be more than 0." : null;
  const newReceipt =
    p.status === "successful" && (body.amount != null || body.payment_date != null || body.account != null);

  const clear = (key: string) => setErrors((e) => ({ ...e, [key]: "" }));

  function submit() {
    setErrors({});
    setTopError("");
    const next: Record<string, string> = {};
    if (!reason.trim()) next.reason = "Say why the payment needs to be corrected.";
    if (amountError) next.amount = amountError;
    if (!changed) {
      setErrors(next);
      setTopError("Nothing changed. Change a value first.");
      return;
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    request.mutate(
      { leadId: p.leadId, enrollmentId: p.enrollmentId, paymentId: p.id, body: { ...body, reason: reason.trim() } },
      {
        onSuccess: onClose,
        onError: (e) => {
          const fields = fieldErrorsOf(e);
          const known = ["amount", "payment_date", "account", "transaction_reference", "notes", "reason"];
          const rest = Object.entries(fields).filter(([k]) => !known.includes(k));
          setErrors(fields);
          // Non-field reasons (one waiting request, voided, Fonepay…) go on top.
          if (rest.length > 0 || Object.keys(fields).length === 0) {
            setTopError(rest.map(([, v]) => v).join(" ") || apiErrorMessage(e, "Could not send the correction"));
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
          {p.account_name ? ` · ${p.account_name}` : ""} · {formatDateTime(p.payment_date)} · Someone else approves it.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-2 sm:grid-cols-2">
        {topError && (
          <p className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm sm:col-span-2">{topError}</p>
        )}
        <div className="grid gap-2">
          <Label htmlFor="correct-payment-amount">Amount</Label>
          <Input
            id="correct-payment-amount"
            type="number"
            inputMode="decimal"
            min={0}
            value={amount}
            disabled={online}
            onChange={(e) => {
              setAmount(e.target.value);
              clear("amount");
            }}
          />
          {errors.amount ? (
            <p className="text-destructive text-xs">{errors.amount}</p>
          ) : amountError ? (
            <p className="text-destructive text-xs">{amountError}</p>
          ) : (
            online && <p className="text-muted-foreground text-xs">Paid online (Fonepay): the amount stays.</p>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="correct-payment-date">Date</Label>
          <Input
            id="correct-payment-date"
            type="datetime-local"
            value={date}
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
          <Label htmlFor="correct-payment-reference">Reference</Label>
          <Input
            id="correct-payment-reference"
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
        {knowsNotes && (
          <div className="grid gap-2">
            <Label htmlFor="correct-payment-notes">Note</Label>
            <Input
              id="correct-payment-notes"
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                clear("notes");
              }}
            />
            {errors.notes && <p className="text-destructive text-xs">{errors.notes}</p>}
          </div>
        )}
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="correct-payment-reason" required>
            Reason
          </Label>
          <Textarea
            id="correct-payment-reason"
            rows={2}
            placeholder="Why the payment needs correcting"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              clear("reason");
            }}
          />
          {errors.reason && <p className="text-destructive text-xs">{errors.reason}</p>}
        </div>
        {newReceipt && (
          <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-700 sm:col-span-2 dark:text-amber-500">
            Once approved, the old receipt is cancelled and a new one issued.
          </p>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="brand" loading={request.isPending} disabled={request.isPending || amountBad} onClick={submit}>
          Send for approval
        </Button>
      </DialogFooter>
    </>
  );
}

/** The latest correction of a payment (or the requester's rejected one), on tap. */
function CorrectionDetailDialog({
  change,
  kind,
  onClose,
}: {
  change: ApiPaymentCorrectionBrief;
  kind: "corrected" | "rejected";
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{kind === "corrected" ? "Payment corrected" : "Correction rejected"}</DialogTitle>
          <DialogDescription>{formatDateTime(change.decided_at ?? change.created_at)}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 py-2">
          {change.summary.map((s) => (
            <p key={s} className="text-sm">
              {s}
            </p>
          ))}
          <p className="text-muted-foreground text-xs">Reason: “{change.reason}”</p>
          {change.requested_by_name && (
            <p className="text-muted-foreground text-xs">Asked by {change.requested_by_name}</p>
          )}
          {change.decided_by_name && (
            <p className="text-muted-foreground text-xs">
              {kind === "corrected" ? "Approved" : "Rejected"} by {change.decided_by_name}
            </p>
          )}
          {kind === "rejected" && change.reject_reason && (
            <p className="text-destructive text-xs">Reject reason: {change.reject_reason}</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Beside a payment: "Correction waiting" until it is decided, "Corrected" when
 * it was (hover or tap shows the latest correction), and the requester's own
 * rejected request with its reason.
 */
export function PaymentCorrectionState({
  payment: p,
}: {
  payment: Pick<
    CorrectablePayment,
    "pending_change" | "pending_change_mine" | "latest_correction" | "my_rejected_change"
  >;
}) {
  const [detail, setDetail] = useState<{ change: ApiPaymentCorrectionBrief; kind: "corrected" | "rejected" } | null>(null);
  const latest = p.latest_correction;
  const rejected = p.my_rejected_change;
  const waiting = p.pending_change != null;
  if (!waiting && !latest && !rejected) return null;
  return (
    <>
      {/* The badges' clicks don't open the lead. */}
      <span className="contents" onClick={(e) => e.stopPropagation()}>
        {waiting && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge variant="secondary" className="cursor-default bg-amber-500/10 text-amber-700 dark:text-amber-500">
                <Hourglass className="size-3" /> Correction waiting
              </Badge>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              {p.pending_change_mine
                ? "Waiting for someone else to approve your correction."
                : "A correction of this payment is waiting for approval."}
            </TooltipContent>
          </Tooltip>
        )}
        {latest && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setDetail({ change: latest, kind: "corrected" })}
                aria-label="Latest correction of this payment"
              >
                <Badge variant="secondary" className="hover:bg-muted cursor-pointer">
                  <BadgeCheck className="size-3" /> Corrected
                </Badge>
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              {latest.summary.map((s) => (
                <p key={s}>{s}</p>
              ))}
              <p className="mt-1 opacity-80">
                “{latest.reason}”
                {latest.decided_by_name ? ` — approved by ${latest.decided_by_name}` : ""}
              </p>
            </TooltipContent>
          </Tooltip>
        )}
        {rejected && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setDetail({ change: rejected, kind: "rejected" })}
                aria-label="Your rejected correction"
              >
                <Badge variant="secondary" className="border-destructive/30 text-destructive cursor-pointer bg-transparent">
                  <X className="size-3" /> Correction rejected
                </Badge>
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              <p>Your correction was rejected{rejected.decided_by_name ? ` by ${rejected.decided_by_name}` : ""}.</p>
              {rejected.reject_reason && <p className="mt-1 opacity-80">Reason: {rejected.reject_reason}</p>}
            </TooltipContent>
          </Tooltip>
        )}
      </span>
      {detail && (
        <CorrectionDetailDialog change={detail.change} kind={detail.kind} onClose={() => setDetail(null)} />
      )}
    </>
  );
}

const CHANGE_TONE: Record<ApiPaymentChangeStatus, string> = {
  pending: "bg-amber-500/10 text-amber-700 dark:text-amber-500",
  approved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  rejected: "bg-destructive/10 text-destructive",
  outdated: "bg-muted text-muted-foreground",
  withdrawn: "bg-muted text-muted-foreground",
};

/** The status of a correction request, as a small badge. */
export function CorrectionStatusBadge({
  status,
  display,
}: {
  status: ApiPaymentChangeStatus;
  display: string;
}) {
  return (
    <Badge variant="secondary" className={CHANGE_TONE[status]}>
      {display}
    </Badge>
  );
}
