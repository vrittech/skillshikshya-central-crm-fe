import { CircleX, History, Hourglass } from "lucide-react";
import { type ReactNode, useState } from "react";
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
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { useDecideCorrection, useRequestCorrection } from "@/hooks/use-payment-changes";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatDateTime, formatDateToNepalIso, formatNPR, toNepalIso } from "@/lib/leads-format";
import type { ApiPayment } from "@/types/leads-api";
import type { ChangedField, PaymentChangeFields, PaymentChangeNote, PaymentCorrections } from "@/types/payment-changes";
import { AccountChips } from "./payment-fields";

/** What a correction needs to know about a payment; the lead page and the Payments list both have it. */
export type CorrectablePayment = PaymentCorrections &
  Pick<
    ApiPayment,
    | "id"
    | "status"
    | "amount"
    | "payment_date"
    | "payment_method"
    | "account"
    | "account_name"
    | "transaction_reference"
    | "notes"
  >;

interface RequestProps {
  payment: CorrectablePayment;
  leadId: number;
  enrollmentId: number;
  onClose: () => void;
}

/** Ask for a payment's amount, date, account, reference or note to be corrected, with a reason. */
export function RequestCorrectionDialog({ open, ...props }: RequestProps & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && props.onClose()}>
      <DialogContent className="max-w-lg">{open && <RequestForm {...props} />}</DialogContent>
    </Dialog>
  );
}

/** The payment's values as the form's boxes show them (the date on the Nepal clock). */
function formValues(p: CorrectablePayment) {
  return {
    amount: String(Number(p.amount)),
    date: formatDateToNepalIso(new Date(p.payment_date)).slice(0, 16),
    account: p.account ?? null,
    reference: p.transaction_reference ?? "",
    notes: p.notes ?? "",
  };
}

type FormValues = ReturnType<typeof formValues>;

function changedFields(saved: FormValues, form: FormValues): PaymentChangeFields {
  const fields: PaymentChangeFields = {};
  if (Number(form.amount) !== Number(saved.amount)) fields.amount = form.amount;
  if (form.date !== saved.date) fields.payment_date = toNepalIso(form.date);
  if (form.account != null && form.account !== saved.account) fields.account = form.account;
  if (form.reference.trim() !== saved.reference.trim()) fields.transaction_reference = form.reference.trim();
  if (form.notes.trim() !== saved.notes.trim()) fields.notes = form.notes.trim();
  return fields;
}

function RequestForm({ payment: p, leadId, enrollmentId, onClose }: RequestProps) {
  const request = useRequestCorrection();
  // A Fonepay payment keeps its amount and account.
  const online = p.payment_method === "fonepay";
  const [saved] = useState(() => formValues(p));
  const [form, setForm] = useState(saved);
  const [reason, setReason] = useState("");
  /** By field name; "form" is for the whole form. */
  const [errors, setErrors] = useState<Record<string, string>>({});

  const fields = changedFields(saved, form);
  const newReceipt = p.status === "successful" && (fields.amount != null || fields.payment_date != null);

  function set(values: Partial<FormValues>, field: string) {
    setForm((f) => ({ ...f, ...values }));
    setErrors((e) => ({ ...e, [field]: "", form: "" }));
  }

  function submit() {
    const missing: Record<string, string> = {};
    if (!(Number(form.amount) > 0)) missing.amount = "Amount must be more than 0.";
    if (!form.date) missing.payment_date = "Pick the date.";
    if (!reason.trim()) missing.reason = "Say why the payment is wrong.";
    if (Object.keys(fields).length === 0) missing.form = "Nothing changed. Change a value first.";
    setErrors(missing);
    if (Object.keys(missing).length > 0) return;

    request.mutate(
      { leadId, enrollmentId, paymentId: p.id, body: { ...fields, reason: reason.trim() } },
      {
        onSuccess: onClose,
        onError: (e) => {
          const byField = fieldErrorsOf(e);
          const shown = ["amount", "payment_date", "account", "transaction_reference", "notes", "reason"];
          const onField = shown.some((field) => byField[field]);
          setErrors(onField ? byField : { form: apiErrorMessage(e, "Could not ask for the correction") });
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
          {p.account_name ? ` · ${p.account_name}` : ""} · {formatDateTime(p.payment_date)}. Nothing changes until
          someone else approves it.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-2 sm:grid-cols-2">
        {errors.form && (
          <p role="alert" className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm sm:col-span-2">
            {errors.form}
          </p>
        )}
        <Field id="correct-amount" label="Amount" error={errors.amount}>
          <Input
            id="correct-amount"
            type="number"
            inputMode="decimal"
            min={0}
            value={form.amount}
            disabled={online}
            onChange={(e) => set({ amount: e.target.value }, "amount")}
          />
          {online && <p className="text-muted-foreground text-xs">Paid online (Fonepay): the amount stays.</p>}
        </Field>
        <Field id="correct-date" label="Date" error={errors.payment_date}>
          <Input
            id="correct-date"
            type="datetime-local"
            value={form.date}
            onChange={(e) => set({ date: e.target.value }, "payment_date")}
          />
        </Field>
        <div className="grid gap-2 sm:col-span-2">
          {online ? (
            <>
              <Label>Account</Label>
              <p className="text-muted-foreground text-sm">{p.account_name || "—"} (paid online: the account stays)</p>
            </>
          ) : (
            <AccountChips value={form.account} onChange={(account) => set({ account }, "account")} remember={false} />
          )}
          <FieldError>{errors.account}</FieldError>
        </div>
        <Field id="correct-reference" label="Reference" error={errors.transaction_reference}>
          <Input
            id="correct-reference"
            placeholder="Transaction ID"
            value={form.reference}
            onChange={(e) => set({ reference: e.target.value }, "transaction_reference")}
          />
        </Field>
        <Field id="correct-notes" label="Notes" error={errors.notes}>
          <Input id="correct-notes" value={form.notes} onChange={(e) => set({ notes: e.target.value }, "notes")} />
        </Field>
        <Field id="correct-reason" label="Reason" required error={errors.reason} className="sm:col-span-2">
          <Textarea
            id="correct-reason"
            rows={2}
            placeholder="What is wrong, and how you know"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setErrors((current) => ({ ...current, reason: "" }));
            }}
          />
        </Field>
        {newReceipt && (
          <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-700 sm:col-span-2 dark:text-amber-400">
            Once approved, the receipt is cancelled and a new one is sent to the student.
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

function FieldError({ children }: { children?: string }) {
  return children ? <p className="text-destructive text-xs">{children}</p> : null;
}

function Field({
  id,
  label,
  required,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <div className="grid gap-2">
        <Label htmlFor={id} required={required}>
          {label}
        </Label>
        {children}
        <FieldError>{error}</FieldError>
      </div>
    </div>
  );
}

/** Reject a waiting correction; the reason goes to the person who asked. */
export function RejectCorrectionDialog({
  change,
  onClose,
}: {
  /** null: closed. */
  change: PaymentChangeNote | null;
  onClose: () => void;
}) {
  const decide = useDecideCorrection();
  return (
    <ReasonDialog
      open={change != null}
      onClose={onClose}
      title="Reject correction"
      description={change?.changes.map((c) => `${c.label}: ${c.before} → ${c.after}`).join("; ")}
      confirmLabel="Reject"
      destructive
      pending={decide.isPending}
      onConfirm={(reason) =>
        change && decide.mutate({ id: change.id, action: "reject", reason }, { onSuccess: onClose })
      }
    />
  );
}

/** Each changed field, before → after. */
export function ChangeLines({ changes }: { changes: ChangedField[] }) {
  return (
    <dl className="grid gap-1 text-sm">
      {changes.map((c) => (
        <div key={c.field} className="flex flex-wrap items-baseline gap-x-2">
          <dt className="text-muted-foreground w-20 shrink-0 text-xs">{c.label}</dt>
          <dd className="min-w-0 break-words">
            <span className="text-muted-foreground line-through">{c.before}</span>
            <span aria-label="changes to"> → </span>
            <span className="font-medium">{c.after}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Beside a payment: a correction waiting, my rejected one, and the latest one applied. */
export function CorrectionBadges({ payment: p }: { payment: PaymentCorrections }) {
  const { pending_change: waiting, my_rejected_change: rejected, last_correction: corrected } = p;
  return (
    <>
      {waiting && (
        <NoteBadge
          change={waiting}
          className="bg-amber-500/10 text-amber-700 dark:text-amber-400"
          icon={<Hourglass className="size-3" />}
          label="Correction waiting"
        />
      )}
      {rejected && (
        <NoteBadge
          change={rejected}
          className="bg-destructive/10 text-destructive"
          icon={<CircleX className="size-3" />}
          label="Correction rejected"
        />
      )}
      {corrected && (
        <NoteBadge
          change={corrected}
          icon={<History className="size-3" />}
          label={p.edit_count > 1 ? `Corrected ×${p.edit_count}` : "Corrected"}
        />
      )}
    </>
  );
}

/** A badge that tells the correction's story on hover, tap or Enter. */
function NoteBadge({
  change: c,
  label,
  icon,
  className,
}: {
  change: PaymentChangeNote;
  label: string;
  icon: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <button
          type="button"
          aria-expanded={open}
          className="focus-visible:ring-ring rounded-full outline-none focus-visible:ring-2"
          onClick={() => setOpen(true)}
          onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
          onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
        >
          <Badge variant="secondary" className={className}>
            {icon} {label}
          </Badge>
        </button>
      </PopoverAnchor>
      <PopoverContent align="end" className="space-y-2 p-3 text-xs" onOpenAutoFocus={(e) => e.preventDefault()}>
        <ChangeLines changes={c.changes} />
        <p>“{c.reason}”</p>
        <p className="text-muted-foreground">
          Asked by {c.requested_by_name ?? "a deleted user"}, {formatDateTime(c.created_at)}
        </p>
        {c.decided_at && (
          <p className={c.reject_reason ? "text-destructive" : "text-muted-foreground"}>
            {c.reject_reason ? "Rejected" : "Approved"} by {c.decided_by_name ?? "a deleted user"},{" "}
            {formatDateTime(c.decided_at)}
            {c.reject_reason && `: “${c.reject_reason}”`}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
