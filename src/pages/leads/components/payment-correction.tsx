import { CheckCheck, Hourglass, X } from "lucide-react";
import { useState } from "react";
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useEnrollmentHistory, useLeadEnrollments } from "@/hooks/use-leads";
import { usePaymentDetail, useRequestCorrection } from "@/hooks/use-payment-corrections";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatDateTime, formatDateToNepalIso, formatNPR, toNepalIso } from "@/lib/leads-format";
import type {
  ApiEnrollmentHistory,
  ApiPaymentCorrectionBody,
  ApiPaymentMethod,
  ApiPaymentPendingChange,
  ApiPaymentRejectedCorrection,
  ApiPaymentWaitingCorrection,
} from "@/types/leads-api";
import { AccountChips } from "./payment-fields";

/** What the correction dialog and the row badges need to know about a payment. */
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
  /** undefined: the list doesn't carry it, so the dialog loads the payment first. */
  notes?: string | null;
  payment_method?: ApiPaymentMethod | null;
  waiting_correction?: ApiPaymentWaitingCorrection | null;
  rejected_correction?: ApiPaymentRejectedCorrection | null;
  /** An edit from before corrections, still waiting. */
  pending_change?: ApiPaymentPendingChange | null;
  edit_count?: number;
}

/** The payment's time on the Nepal clock, as the datetime box shows it. */
const localTime = (iso: string) => (iso ? formatDateToNepalIso(new Date(iso)).slice(0, 16) : "");

/**
 * Ask for a payment's amount, date, account, reference or note to be corrected,
 * with a reason. Nothing changes until someone else approves it.
 */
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
      <DialogContent className="max-w-lg">
        {open && <CorrectionLoader payment={payment} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function CorrectionLoader({ payment, onClose }: { payment: CorrectablePayment; onClose: () => void }) {
  const incomplete = payment.notes === undefined;
  const detail = usePaymentDetail(
    { leadId: payment.leadId, enrollmentId: payment.enrollmentId, paymentId: payment.id },
    incomplete,
  );
  if (incomplete && detail.isLoading) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Request correction</DialogTitle>
          <DialogDescription>Loading the payment…</DialogDescription>
        </DialogHeader>
        <Skeleton className="h-64 w-full" />
      </>
    );
  }
  // When it couldn't be loaded, the note is just not offered.
  return <CorrectionForm payment={detail.data ? { ...payment, notes: detail.data.notes } : payment} onClose={onClose} />;
}

const FIELDS = ["amount", "payment_date", "account", "transaction_reference", "notes", "reason"];

function CorrectionForm({ payment, onClose }: { payment: CorrectablePayment; onClose: () => void }) {
  const request = useRequestCorrection();
  // As it was when the dialog opened: a live update meanwhile must not count as a change made here.
  const [p] = useState(payment);
  // A Fonepay payment keeps its amount and account.
  const online = p.payment_method === "fonepay";
  const knowsNotes = p.notes !== undefined;
  const initialDate = localTime(p.payment_date);

  // The most it can be: what is left, less other pending payments, plus this payment itself.
  const { enrollments } = useLeadEnrollments(p.leadId);
  const enrollment = enrollments.find((e) => e.id === p.enrollmentId);
  const most = enrollment
    ? Math.round(
        (Number(enrollment.remaining_amount) - (Number(enrollment.pending_total) || 0) + Number(p.amount)) * 100,
      ) / 100
    : null;

  const [amount, setAmount] = useState(String(Number(p.amount)));
  const [date, setDate] = useState(initialDate);
  const [account, setAccount] = useState<number | null>(p.account ?? null);
  const [reference, setReference] = useState(p.transaction_reference ?? "");
  const [notes, setNotes] = useState(p.notes ?? "");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [topError, setTopError] = useState("");

  // Only what changed is sent. An account that was switched off can't be
  // picked, so a cleared pick means "no change".
  const body: Omit<ApiPaymentCorrectionBody, "reason"> = {};
  if (!online && Number(amount) !== Number(p.amount)) body.amount = amount.trim();
  if (date && date !== initialDate) body.payment_date = toNepalIso(date);
  if (!online && account != null && account !== (p.account ?? null)) body.account = account;
  if (reference.trim() !== (p.transaction_reference ?? "").trim()) body.transaction_reference = reference.trim();
  if (knowsNotes && notes.trim() !== (p.notes ?? "").trim()) body.notes = notes.trim();

  const amountError = !(Number(amount) > 0)
    ? "Amount must be more than 0."
    : body.amount == null
      ? null
      : !/^\d*\.?\d{0,2}$/.test(body.amount)
        ? "Use at most 2 decimal places."
        : most != null && Number(amount) > most
          ? `More than this payment can be (${formatNPR(Math.max(most, 0))})`
          : null;
  const dateError = date ? null : "Pick a date.";
  const changed = Object.keys(body).length > 0;
  const newReceipt = p.status === "successful" && (body.amount != null || body.payment_date != null);

  const clear = (key: string) => {
    setErrors((e) => ({ ...e, [key]: "" }));
    setTopError("");
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (request.isPending || !changed || amountError || dateError || !reason.trim()) return;
    setErrors({});
    setTopError("");
    request.mutate(
      { leadId: p.leadId, enrollmentId: p.enrollmentId, paymentId: p.id, body: { ...body, reason: reason.trim() } },
      {
        onSuccess: onClose,
        onError: (error) => {
          const fields = fieldErrorsOf(error);
          const rest = Object.entries(fields).filter(([k]) => !FIELDS.includes(k));
          setErrors(fields);
          // Reasons about the payment as a whole (one at a time, voided, Fonepay…) go on top.
          if (rest.length > 0 || Object.keys(fields).length === 0) {
            setTopError(rest.map(([, v]) => v).join(" ") || apiErrorMessage(error, "Could not ask for the correction"));
          }
        },
      },
    );
  }

  const fieldError = (key: string, own?: string | null) => {
    const text = own || errors[key];
    return text ? (
      <p id={`correct-${key}-error`} role="alert" className="text-destructive text-xs">
        {text}
      </p>
    ) : null;
  };
  const invalid = (key: string, own?: string | null) =>
    own || errors[key] ? { "aria-invalid": true, "aria-describedby": `correct-${key}-error` } : {};

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Request correction</DialogTitle>
        <DialogDescription>
          {formatNPR(Number(p.amount))}
          {p.account_name ? ` · ${p.account_name}` : ""} · {formatDateTime(p.payment_date)}. The payment stays as it is
          until someone else approves the correction.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-2 sm:grid-cols-2">
        {topError && (
          <p role="alert" className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm sm:col-span-2">
            {topError}
          </p>
        )}
        <div className="grid content-start gap-2">
          <Label htmlFor="correct-amount">Amount</Label>
          <Input
            id="correct-amount"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={amount}
            disabled={online}
            onChange={(e) => {
              setAmount(e.target.value);
              clear("amount");
            }}
            {...invalid("amount", amountError)}
          />
          {fieldError("amount", amountError) ??
            (online ? (
              <p className="text-muted-foreground text-xs">Paid online (Fonepay): the amount stays.</p>
            ) : (
              most != null && <p className="text-muted-foreground text-xs">Up to {formatNPR(Math.max(most, 0))}</p>
            ))}
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor="correct-date">Date</Label>
          <Input
            id="correct-date"
            type="datetime-local"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              clear("payment_date");
            }}
            {...invalid("payment_date", dateError)}
          />
          {fieldError("payment_date", dateError)}
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <p className="text-sm font-medium">Account</p>
          {online ? (
            <p className="text-muted-foreground text-sm">{p.account_name || "—"} (paid online: the account stays)</p>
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
          {fieldError("account")}
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor="correct-reference">Reference</Label>
          <Input
            id="correct-reference"
            placeholder="Transaction ID"
            maxLength={255}
            value={reference}
            onChange={(e) => {
              setReference(e.target.value);
              clear("transaction_reference");
            }}
            {...invalid("transaction_reference")}
          />
          {fieldError("transaction_reference")}
        </div>
        {knowsNotes && (
          <div className="grid content-start gap-2">
            <Label htmlFor="correct-notes">Notes</Label>
            <Input
              id="correct-notes"
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                clear("notes");
              }}
              {...invalid("notes")}
            />
            {fieldError("notes")}
          </div>
        )}
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="correct-reason" required>
            Reason
          </Label>
          <Textarea
            id="correct-reason"
            rows={2}
            placeholder="Why the payment needs correcting"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              clear("reason");
            }}
            {...invalid("reason")}
          />
          {fieldError("reason")}
        </div>
        {newReceipt && (
          <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-700 sm:col-span-2">
            Once approved, the receipt is cancelled and a new one is sent to the student.
          </p>
        )}
      </div>
      <DialogFooter className="items-center">
        {!changed && <p className="text-muted-foreground mr-auto text-xs">Change a value first.</p>}
        <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="brand"
          className="w-full sm:w-auto"
          loading={request.isPending}
          disabled={!changed || !!amountError || !!dateError || !reason.trim()}
        >
          Send for approval
        </Button>
      </DialogFooter>
    </form>
  );
}

/* ------------------------------------------------------------ row badges */

/** A badge that shows more on hover, tap, or Enter. */
function BadgePopover({ badge, label, children }: { badge: React.ReactNode; label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState<false | "hover" | "click">(false);
  return (
    <Popover open={open !== false} onOpenChange={(o) => setOpen(o && "click")}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className="focus-visible:ring-ring/50 cursor-pointer rounded-full outline-none focus-visible:ring-3"
          onPointerEnter={(e) => e.pointerType === "mouse" && setOpen((o) => o || "hover")}
          onPointerLeave={() => setOpen((o) => (o === "hover" ? false : o))}
          onClick={(e) => {
            // A click on a badge already open by hover keeps it open.
            e.preventDefault();
            setOpen("click");
          }}
        >
          {badge}
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="max-w-[calc(100vw-2rem)] space-y-1.5 p-3 text-xs break-words"
        collisionPadding={16}
        onOpenAutoFocus={(e) => open === "hover" && e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

/** Who asked and who approved a correction, from its history row. */
function correctionPeople(h: ApiEnrollmentHistory) {
  const name = (v: unknown) => (typeof v === "string" && v ? v : null);
  return { asked: name(h.after?.requested_by), approved: name(h.after?.approved_by) ?? h.performed_by_name };
}

/** A "Payment corrected" history row: what changed and why, then who asked and who approved. */
export function CorrectionHistoryText({ row }: { row: ApiEnrollmentHistory }) {
  const { asked, approved } = correctionPeople(row);
  // The server ends the reason with the two names, which have their own line here.
  const suffix = ` (Asked by ${asked}, approved by ${approved}.)`;
  const text = row.reason.endsWith(suffix) ? row.reason.slice(0, -suffix.length) : row.reason;
  return (
    <>
      <p className="mt-0.5 break-words">“{text}”</p>
      <p className="text-muted-foreground mt-0.5 text-xs">
        Asked by {asked ?? "a removed user"} · Approved by {approved ?? "a removed user"}
      </p>
    </>
  );
}

/**
 * Beside a payment: "Correction waiting", "Corrected" and "Correction rejected"
 * (my own), each with its details. Without `leadId` and `enrollmentId`
 * "Corrected" is left out: it comes from the enrollment's history, a request per
 * enrollment, too many for a list across every lead.
 */
export function PaymentCorrectionState({
  payment: p,
  leadId,
  enrollmentId,
}: {
  payment: Pick<CorrectablePayment, "id" | "waiting_correction" | "rejected_correction">;
  leadId?: number;
  enrollmentId?: number;
}) {
  const { history } = useEnrollmentHistory(leadId, enrollmentId);

  const waiting = p.waiting_correction;
  const rejected = p.rejected_correction;
  const corrected = history.filter((h) => h.action === "correct_payment" && h.after?.payment === p.id);

  return (
    <>
      {waiting && (
        <BadgePopover
          label="Correction waiting: see what was asked"
          badge={
            <Badge variant="secondary" className="bg-amber-500/10 text-amber-700">
              <Hourglass /> Correction waiting
            </Badge>
          }
        >
          {waiting.summary.map((s) => (
            <p key={s} className="font-medium">
              {s}
            </p>
          ))}
          <p>“{waiting.reason}”</p>
          <p className="text-muted-foreground">
            Asked by {waiting.requested_by_name ?? "a removed user"}, {formatDateTime(waiting.created_at)}
          </p>
        </BadgePopover>
      )}
      {corrected.length > 0 && (
        <BadgePopover
          label="Corrected: see the latest correction"
          badge={
            <Badge variant="secondary">
              <CheckCheck /> Corrected{corrected.length > 1 ? ` ×${corrected.length}` : ""}
            </Badge>
          }
        >
          <p className="font-medium">Corrected {formatDateTime(corrected[0].created_at)}</p>
          <CorrectionHistoryText row={corrected[0]} />
        </BadgePopover>
      )}
      {rejected && (
        <BadgePopover
          label="Correction rejected: see why"
          badge={
            <Badge variant="secondary" className="bg-destructive/10 text-destructive">
              <X /> Correction rejected
            </Badge>
          }
        >
          {rejected.summary.map((s) => (
            <p key={s} className="font-medium">
              {s}
            </p>
          ))}
          <p>You asked: “{rejected.reason}”</p>
          <p className="text-destructive">
            Rejected by {rejected.decided_by_name ?? "a removed user"}: “{rejected.reject_reason}”
          </p>
        </BadgePopover>
      )}
    </>
  );
}
