import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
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
import { useRequestPaymentChange } from "@/hooks/use-leads";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatDateToNepalIso, formatNPR, toNepalIso } from "@/lib/leads-format";
import { availableForCorrection, paymentAmountError } from "@/lib/payment-amounts";
import { leadsService } from "@/services/leads.service";
import type { ApiPaymentChangePayload } from "@/types/leads-api";
import { AccountChips } from "./payment-fields";

function FieldError({ children }: { children?: string | null }) {
  if (!children) return null;
  return <p className="text-destructive text-xs">{children}</p>;
}

/**
 * Ask for a payment to be corrected. The payment itself does not change yet:
 * someone else with the approve right checks the request and accepts or
 * rejects it. Only fields the user actually changes are sent.
 */
export function PaymentCorrectionDialog({
  open,
  onClose,
  leadId,
  enrollmentId,
  paymentId,
  amount,
  paymentDate,
  accountId,
  accountName,
  reference,
  notes,
  remainingAmount,
  pendingTotal,
}: {
  open: boolean;
  onClose: () => void;
  leadId: number;
  enrollmentId: number;
  paymentId: number;
  amount: number;
  paymentDate: string;
  accountId?: number | null;
  accountName?: string;
  reference?: string | null;
  notes?: string | null;
  /** Pass both from the lead page so the amount check is instant. */
  remainingAmount?: number | null;
  pendingTotal?: number | null;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {open && (
          <RequestCorrectionForm
            onClose={onClose}
            leadId={leadId}
            enrollmentId={enrollmentId}
            paymentId={paymentId}
            amount={amount}
            paymentDate={paymentDate}
            accountId={accountId}
            accountName={accountName}
            reference={reference}
            notes={notes}
            remainingAmount={remainingAmount}
            pendingTotal={pendingTotal}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RequestCorrectionForm({
  onClose,
  leadId,
  enrollmentId,
  paymentId,
  amount,
  paymentDate,
  accountId,
  accountName,
  reference,
  notes,
  remainingAmount,
  pendingTotal,
}: {
  onClose: () => void;
  leadId: number;
  enrollmentId: number;
  paymentId: number;
  amount: number;
  paymentDate: string;
  accountId?: number | null;
  accountName?: string;
  reference?: string | null;
  notes?: string | null;
  remainingAmount?: number | null;
  pendingTotal?: number | null;
}) {
  const [amountInput, setAmountInput] = useState(String(amount));
  const initialDate = formatDateToNepalIso(new Date(paymentDate)).slice(0, 16);
  const [dateInput, setDateInput] = useState(initialDate);
  const [account, setAccount] = useState<number | null>(accountId ?? null);
  const initialReference = (reference ?? "").trim();
  const [referenceInput, setReferenceInput] = useState(reference ?? "");
  const initialNotes = (notes ?? "").trim();
  const [notesInput, setNotesInput] = useState(notes ?? "");
  const [reason, setReason] = useState("");
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [reasonError, setReasonError] = useState("");

  // The payments page does not carry the enrollment, so load its figures there.
  const needsEnrollment = remainingAmount == null || pendingTotal == null;
  const enrollmentQ = useQuery({
    queryKey: ["lead", "enrollment", leadId, enrollmentId],
    queryFn: () => leadsService.enrollment(leadId, enrollmentId),
    enabled: needsEnrollment,
  });
  const remaining =
    remainingAmount ?? (enrollmentQ.data ? Number(enrollmentQ.data.remaining_amount) : null);
  const pending =
    pendingTotal ??
    (enrollmentQ.data ? Number(enrollmentQ.data.pending_total ?? 0) : null);
  const hasLimit = remaining != null && pending != null;
  const amountLimit = hasLimit ? availableForCorrection(remaining, pending, amount) : null;

  const amountEmpty = amountInput.trim() === "";
  const amountNumber = Number(amountInput);
  const amountChanged = amountEmpty || amountNumber !== amount;
  const amountError = !amountChanged
    ? null
    : amountEmpty || !Number.isFinite(amountNumber)
      ? "Enter the amount."
      : amountNumber <= 0
        ? "Amount must be more than 0."
        : amountLimit != null && amountLimit <= 0
          ? "Nothing is left to pay on this enrollment."
          : amountLimit != null
            ? paymentAmountError(amountInput, amountLimit)
            : null;
  const dateChanged = dateInput !== initialDate;
  const dateError = dateChanged && !dateInput ? "Give the payment date." : null;
  const accountChanged = account != null && account !== (accountId ?? null);
  const referenceChanged = referenceInput.trim() !== initialReference;
  const notesChanged = notesInput.trim() !== initialNotes;
  const hasChanges = amountChanged || dateChanged || accountChanged || referenceChanged || notesChanged;

  const request = useRequestPaymentChange();
  const saving = request.isPending;

  function clearError(field: string) {
    setServerErrors((p) => ({ ...p, [field]: "" }));
    setFormError("");
  }

  function submit() {
    setFormError("");
    setReasonError("");
    if (!hasChanges) {
      setFormError("Nothing changed. Change at least one field to ask for a correction.");
      return;
    }
    if (!reason.trim()) {
      setReasonError("Give a reason for the correction.");
      return;
    }
    if (amountError || dateError) return;
    const payload: ApiPaymentChangePayload = { reason: reason.trim() };
    if (amountChanged) payload.amount = amountInput.trim();
    if (dateChanged) payload.payment_date = toNepalIso(dateInput);
    if (accountChanged && account != null) payload.account = account;
    if (referenceChanged) payload.transaction_reference = referenceInput.trim();
    if (notesChanged) payload.notes = notesInput.trim();
    setServerErrors({});
    request.mutate(
      { leadId, enrollmentId, id: paymentId, payload },
      {
        onSuccess: onClose,
        onError: (e) => {
          const errors = fieldErrorsOf(e);
          if (Object.keys(errors).length > 0) {
            setServerErrors(errors);
          } else {
            setFormError(apiErrorMessage(e, "Could not request the correction"));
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
          Nothing changes until someone with the approve right accepts it.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-2 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="correction-amount" required>
            Amount
          </Label>
          <Input
            id="correction-amount"
            type="number"
            inputMode="decimal"
            min={0}
            value={amountInput}
            onChange={(e) => {
              setAmountInput(e.target.value);
              clearError("amount");
            }}
          />
          {amountError || serverErrors.amount ? (
            <FieldError>{amountError || serverErrors.amount}</FieldError>
          ) : amountLimit != null && amountLimit > 0 ? (
            <p className="text-muted-foreground text-xs">
              Up to {formatNPR(amountLimit)} for this payment
              {pending != null && pending > 0 ? ` (${formatNPR(pending)} pending)` : ""}
            </p>
          ) : enrollmentQ.isLoading ? (
            <p className="text-muted-foreground text-xs">Loading what is left to pay…</p>
          ) : enrollmentQ.isError ? (
            <p className="text-muted-foreground text-xs">
              Could not load what is left to pay. The server still checks the amount.
            </p>
          ) : null}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="correction-date" required>
            Date
          </Label>
          <Input
            id="correction-date"
            type="datetime-local"
            value={dateInput}
            onChange={(e) => {
              setDateInput(e.target.value);
              clearError("payment_date");
            }}
          />
          {dateError || serverErrors.payment_date ? (
            <FieldError>{dateError || serverErrors.payment_date}</FieldError>
          ) : null}
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label>Account</Label>
          <AccountChips
            value={account}
            onChange={(v) => {
              setAccount(v);
              clearError("account");
            }}
            remember={false}
          />
          {serverErrors.account ? <FieldError>{serverErrors.account}</FieldError> : null}
          {accountName && (account == null || account === (accountId ?? null)) ? (
            <p className="text-muted-foreground text-xs">Current account: {accountName}</p>
          ) : null}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="correction-reference">Reference</Label>
          <Input
            id="correction-reference"
            placeholder="Transaction ID"
            value={referenceInput}
            onChange={(e) => {
              setReferenceInput(e.target.value);
              clearError("transaction_reference");
            }}
          />
          {serverErrors.transaction_reference ? (
            <FieldError>{serverErrors.transaction_reference}</FieldError>
          ) : null}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="correction-notes">Notes</Label>
          <Textarea
            id="correction-notes"
            rows={2}
            value={notesInput}
            onChange={(e) => {
              setNotesInput(e.target.value);
              clearError("notes");
            }}
          />
          {serverErrors.notes ? <FieldError>{serverErrors.notes}</FieldError> : null}
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="correction-reason" required>
            Reason
          </Label>
          <Textarea
            id="correction-reason"
            rows={3}
            placeholder="Why is this payment wrong?"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setReasonError("");
              clearError("reason");
            }}
          />
          {reasonError || serverErrors.reason ? (
            <FieldError>{reasonError || serverErrors.reason}</FieldError>
          ) : null}
        </div>
        {formError ? (
          <p role="alert" className="text-destructive text-sm sm:col-span-2">
            {formError}
          </p>
        ) : null}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="brand"
          loading={saving}
          disabled={saving || !!amountError || !!dateError}
          onClick={submit}
        >
          Request correction
        </Button>
      </DialogFooter>
    </>
  );
}
