import { CircleX, Hourglass, PencilLine } from "lucide-react";
import { useRef, useState } from "react";
import { AlertBanner } from "@/components/states/alert-banner";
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
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { useRequestChange } from "@/hooks/use-payment-changes";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatDateTime, formatDateToNepalIso, formatNPR, toNepalIso } from "@/lib/leads-format";
import type { ApiPaymentMethod } from "@/types/leads-api";
import type {
  PaymentChangeDiff,
  PaymentChangeNote,
  PaymentChangeState,
  RequestChangeBody,
} from "@/types/payment-changes";
import { AccountChips } from "./payment-fields";

/** The payment's fields the correction dialog starts from. */
export interface CorrectablePayment {
  id: number;
  leadId: number;
  enrollmentId: number;
  status: string;
  amount: number;
  payment_date: string;
  account?: number | null;
  account_name?: string;
  transaction_reference: string | null;
  notes: string | null;
  payment_method: ApiPaymentMethod | null;
}

const FIELDS = ["amount", "payment_date", "account", "transaction_reference", "notes", "reason"];

/** Ask for a payment to be corrected. It changes once someone else approves it. */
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
      <DialogContent className="max-w-lg">{open && <CorrectionForm payment={payment} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function CorrectionForm({ payment: p, onClose }: { payment: CorrectablePayment; onClose: () => void }) {
  const request = useRequestChange();
  // Paid by the student on the fee page: Fonepay's amount and account are right.
  const online = p.payment_method === "fonepay";
  // The time on the Nepal clock, as the date box shows it.
  const paidAt = formatDateToNepalIso(new Date(p.payment_date)).slice(0, 16);

  const [amount, setAmount] = useState(String(p.amount));
  const [date, setDate] = useState(paidAt);
  const [account, setAccount] = useState<number | null>(p.account ?? null);
  const [reference, setReference] = useState(p.transaction_reference ?? "");
  const [notes, setNotes] = useState(p.notes ?? "");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Only what differs is sent.
  const changes: Omit<RequestChangeBody, "reason"> = {};
  if (Number(amount) !== p.amount) changes.amount = amount;
  if (date && date !== paidAt) changes.payment_date = toNepalIso(date);
  // No pick means no change: an account no longer in use isn't offered.
  if (account != null && account !== p.account) changes.account = account;
  if (reference.trim() !== (p.transaction_reference ?? "")) changes.transaction_reference = reference.trim();
  if (notes.trim() !== (p.notes ?? "")) changes.notes = notes.trim();
  const newReceipt = p.status === "successful" && (changes.amount != null || changes.payment_date != null);

  function submit() {
    if (Object.keys(changes).length === 0) return setErrors({ form: "Nothing changed. Change a value first." });
    if (!(Number(amount) > 0)) return setErrors({ amount: "Amount must be more than 0." });
    if (!reason.trim()) return setErrors({ reason: "Say why it needs correcting." });
    setErrors({});
    request.mutate(
      {
        leadId: p.leadId,
        enrollmentId: p.enrollmentId,
        paymentId: p.id,
        body: { ...changes, reason: reason.trim() },
      },
      {
        onSuccess: onClose,
        onError: (e) => {
          const fields = fieldErrorsOf(e);
          const onField = Object.keys(fields).some((key) => FIELDS.includes(key));
          setErrors(onField ? fields : { form: apiErrorMessage(e, "Could not ask for the correction") });
        },
      },
    );
  }

  const error = (key: string) => errors[key] && <p className="text-destructive text-xs">{errors[key]}</p>;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Request correction</DialogTitle>
        <DialogDescription>
          {formatNPR(p.amount)}
          {p.account_name ? ` · ${p.account_name}` : ""} · {formatDateTime(p.payment_date)}. It changes once someone
          else approves it.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-2 sm:grid-cols-2">
        {errors.form && (
          <AlertBanner intent="error" className="sm:col-span-2">
            {errors.form}
          </AlertBanner>
        )}
        <div className="grid content-start gap-2">
          <Label htmlFor="correct-amount">Amount</Label>
          <Input
            id="correct-amount"
            type="number"
            inputMode="decimal"
            min={0}
            value={amount}
            disabled={online}
            aria-invalid={!!errors.amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          {error("amount")}
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor="correct-date">Date</Label>
          <Input
            id="correct-date"
            type="datetime-local"
            value={date}
            aria-invalid={!!errors.payment_date}
            onChange={(e) => setDate(e.target.value)}
          />
          {error("payment_date")}
        </div>
        <div className="grid gap-2 sm:col-span-2">
          {online ? (
            <p className="text-muted-foreground text-xs">Paid online (Fonepay): the amount and account stay.</p>
          ) : (
            <>
              <Label>Account</Label>
              <AccountChips value={account} onChange={setAccount} remember={false} />
            </>
          )}
          {error("account")}
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor="correct-reference">Reference</Label>
          <Input
            id="correct-reference"
            placeholder="Transaction ID"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
          {error("transaction_reference")}
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor="correct-notes">Notes</Label>
          <Input id="correct-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          {error("notes")}
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="correct-reason" required>
            Reason
          </Label>
          <Textarea
            id="correct-reason"
            rows={2}
            placeholder="e.g. Typed 5000, the student paid 15000"
            value={reason}
            aria-invalid={!!errors.reason}
            onChange={(e) => setReason(e.target.value)}
          />
          {error("reason")}
        </div>
        {newReceipt && (
          <p className="text-muted-foreground text-xs sm:col-span-2">
            Once approved, the receipt is cancelled and the student is emailed a new one.
          </p>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="brand" loading={request.isPending} onClick={submit}>
          Send for approval
        </Button>
      </DialogFooter>
    </>
  );
}

/** Before → after of each field that changes. */
export function ChangeDiff({ diff }: { diff: PaymentChangeDiff[] }) {
  return (
    <dl className="grid gap-1 text-sm">
      {diff.map((d) => (
        <div key={d.label} className="flex flex-wrap items-baseline gap-x-2">
          <dt className="text-muted-foreground w-20 shrink-0 text-xs">{d.label}</dt>
          <dd className="min-w-0 break-words">
            <span className="text-muted-foreground line-through">{d.before}</span> →{" "}
            <span className="font-medium">{d.after}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A badge that shows a correction when pointed at, tapped or opened with the keyboard. */
function CorrectionBadge({
  note,
  icon: Icon,
  label,
  className,
}: {
  note: PaymentChangeNote;
  icon: React.ComponentType;
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const badge = useRef<HTMLButtonElement>(null);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <button
          ref={badge}
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          // A tap also sends "enter" and "leave"; only a mouse hovers.
          onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
          onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
        >
          <Badge variant="secondary" className={className}>
            <Icon /> {label}
          </Badge>
        </button>
      </PopoverAnchor>
      <PopoverContent
        className="space-y-2 p-3"
        onOpenAutoFocus={(e) => e.preventDefault()}
        // Pressing the badge itself is not a click outside.
        onInteractOutside={(e) => badge.current?.contains(e.target as Node) && e.preventDefault()}
      >
        <ChangeDiff diff={note.diff} />
        <p className="text-sm">“{note.reason}”</p>
        <p className="text-muted-foreground text-xs">
          Asked by {note.requested_by_name ?? "a deleted user"}, {formatDateTime(note.created_at)}
        </p>
        {note.reject_reason && <p className="text-destructive text-sm">Rejected: “{note.reject_reason}”</p>}
        {note.decided_at && (
          <p className="text-muted-foreground text-xs">
            {note.reject_reason ? "Rejected" : "Approved"} by {note.decided_by_name ?? "a deleted user"},{" "}
            {formatDateTime(note.decided_at)}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Beside a payment: a correction waiting, my rejected one, and the latest applied. */
export function PaymentCorrectionState({ payment: p }: { payment: PaymentChangeState }) {
  return (
    <>
      {p.pending_change && (
        <CorrectionBadge
          note={p.pending_change}
          icon={Hourglass}
          label="Correction waiting"
          className="bg-amber-500/10 text-amber-700"
        />
      )}
      {p.my_rejected_change && (
        <CorrectionBadge
          note={p.my_rejected_change}
          icon={CircleX}
          label="Correction rejected"
          className="bg-destructive/10 text-destructive"
        />
      )}
      {p.last_correction && <CorrectionBadge note={p.last_correction} icon={PencilLine} label="Corrected" />}
    </>
  );
}
