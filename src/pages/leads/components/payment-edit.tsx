import { CheckCheck, History, Hourglass, MoreHorizontal, Undo2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import {
  useDecidePaymentChange,
  useEditPayment,
  usePaymentChanges,
  usePaymentEditRights,
} from "@/hooks/use-payment-changes";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatDateTime, formatDateToNepalIso, formatNPR, toNepalIso } from "@/lib/leads-format";
import type {
  ApiPaymentChange,
  ApiPaymentChangeStatus,
  ApiPaymentEditBody,
  ApiPaymentMethod,
  ApiPaymentPendingChange,
} from "@/types/leads-api";
import { AccountChips } from "./payment-fields";

/** What the edit dialog and the row badges need to know about a payment. */
export interface EditablePayment {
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
  pending_change?: ApiPaymentPendingChange | null;
  latest_correction?: import("@/types/leads-api").ApiPaymentLatestCorrection | null;
  rejected_correction?: import("@/types/leads-api").ApiPaymentRejectedCorrection | null;
  edit_count?: number;
}

const amountText = (v: string | number) => String(Number(v));
/** The payment's time on the Nepal clock, as the datetime box shows it. */
const localTime = (iso: string) => (iso ? formatDateToNepalIso(new Date(iso)).slice(0, 16) : "");

/**
 * Edit a payment's amount, date, account, reference or note, with a reason.
 * With Payment: Edit it is applied at once; with only the ask right it waits
 * for someone who can edit payments to approve it.
 */
export function PaymentEditDialog({
  open,
  onClose,
  payment,
}: {
  open: boolean;
  onClose: () => void;
  payment: EditablePayment;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">{open && <EditForm payment={payment} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function EditForm({ payment: p, onClose }: { payment: EditablePayment; onClose: () => void }) {
  const { direct } = usePaymentEditRights();
  const edit = useEditPayment();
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
  const body: Omit<ApiPaymentEditBody, "reason"> = {};
  if (!online && amount.trim() !== "" && Number(amount) !== Number(initial.amount)) body.amount = amount.trim();
  if (date && date !== initial.date) body.payment_date = toNepalIso(date);
  if (!online && account != null && account !== (p.account ?? null)) body.account = account;
  if (reference.trim() !== initial.reference.trim()) body.transaction_reference = reference.trim();
  if (knowsNotes && notes.trim() !== initial.notes.trim()) body.notes = notes.trim();
  const changed = Object.keys(body).length > 0;
  const amountBad = amount.trim() === "" || !(Number(amount) > 0);
  const newReceipt =
    direct &&
    p.status === "successful" &&
    (body.amount != null || body.payment_date != null || body.account != null || body.transaction_reference != null);

  const clear = (key: string) => setErrors((e) => ({ ...e, [key]: "" }));

  function submit() {
    setErrors({});
    setTopError("");
    edit.mutate(
      { leadId: p.leadId, enrollmentId: p.enrollmentId, paymentId: p.id, body: { ...body, reason: reason.trim() } },
      {
        onSuccess: onClose,
        onError: (e) => {
          const fields = fieldErrorsOf(e);
          const known = ["amount", "payment_date", "account", "transaction_reference", "notes", "reason"];
          const rest = Object.entries(fields).filter(([k]) => !known.includes(k));
          setErrors(fields);
          // Non-field reasons (one edit at a time, voided, Fonepay…) go on top.
          if (rest.length > 0 || Object.keys(fields).length === 0) {
            setTopError(rest.map(([, v]) => v).join(" ") || apiErrorMessage(e, "Could not edit the payment"));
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
          {!direct && " · Applied once someone who can edit payments approves it."}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-2 sm:grid-cols-2">
        {topError && (
          <p className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm sm:col-span-2">{topError}</p>
        )}
        <div className="grid gap-2">
          <Label htmlFor="edit-payment-amount">Amount</Label>
          <Input
            id="edit-payment-amount"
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
          ) : amountBad ? (
            <p className="text-destructive text-xs">Amount must be more than 0.</p>
          ) : (
            online && <p className="text-muted-foreground text-xs">Paid online (Fonepay): the amount stays.</p>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="edit-payment-date">Date</Label>
          <Input
            id="edit-payment-date"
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
          <Label htmlFor="edit-payment-reference">Reference</Label>
          <Input
            id="edit-payment-reference"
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
            <Label htmlFor="edit-payment-notes">Note</Label>
            <Input
              id="edit-payment-notes"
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
          <Label htmlFor="edit-payment-reason" required>
            Reason
          </Label>
          <Textarea
            id="edit-payment-reason"
            rows={2}
            placeholder="Why the payment is edited"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              clear("reason");
            }}
          />
          {errors.reason && <p className="text-destructive text-xs">{errors.reason}</p>}
        </div>
        {newReceipt && (
          <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-700 sm:col-span-2">
            The receipt will be cancelled and a new one sent to the student.
          </p>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="brand"
          loading={edit.isPending}
          disabled={edit.isPending || !changed || amountBad || !reason.trim()}
          onClick={submit}
        >
          {direct ? "Save changes" : "Send for approval"}
        </Button>
      </DialogFooter>
    </>
  );
}

/** Reject a waiting edit, with an optional reason for the person who asked. */
export function RejectEditDialog({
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
  const decide = useDecidePaymentChange();
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (open) setReason("");
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Reject this edit?</DialogTitle>
          <DialogDescription>{summary.join("; ")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 py-2">
          <Label htmlFor="reject-edit-reason">Reason (optional)</Label>
          <Textarea
            id="reject-edit-reason"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Told to the person who asked"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Back
          </Button>
          <Button
            variant="destructive"
            loading={decide.isPending}
            disabled={decide.isPending}
            onClick={() =>
              decide.mutate({ id: changeId, action: "reject", reason: reason.trim() }, { onSuccess: onClose })
            }
          >
            Reject edit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A waiting edit's "…" menu: Approve / Reject (Payment: Edit) or Cancel (the person who asked). */
export function EditDecisionMenu({
  change,
  canDecide,
  canCancel,
}: {
  change: { id: number; summary: string[] };
  canDecide: boolean;
  canCancel: boolean;
}) {
  const decide = useDecidePaymentChange();
  const [rejecting, setRejecting] = useState(false);
  if (!canDecide && !canCancel) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground size-8 rounded-full"
            title="Correction actions"
            aria-label="Correction actions"
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canDecide && (
            <DropdownMenuItem
              disabled={decide.isPending}
              onSelect={() => decide.mutate({ id: change.id, action: "approve" })}
            >
              <CheckCheck /> Approve
            </DropdownMenuItem>
          )}
          {canDecide && (
            <DropdownMenuItem variant="destructive" disabled={decide.isPending} onSelect={() => setRejecting(true)}>
              <X /> Reject
            </DropdownMenuItem>
          )}
          {canCancel && (
            <DropdownMenuItem
              disabled={decide.isPending}
              onSelect={() => decide.mutate({ id: change.id, action: "cancel" })}
            >
              <Undo2 /> Cancel request
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {canDecide && (
        <RejectEditDialog
          open={rejecting}
          onClose={() => setRejecting(false)}
          changeId={change.id}
          summary={change.summary}
        />
      )}
    </>
  );
}

export function PaymentEditState({ payment: p }: { payment: Pick<EditablePayment, "id" | "pending_change" | "edit_count" | "latest_correction" | "rejected_correction"> }) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const pc = p.pending_change;
  const latest = p.latest_correction;
  const rejected = p.rejected_correction;
  const edits = p.edit_count ?? 0;
  if (!pc && edits === 0 && !rejected) return null;
  return (
    <>
      {pc && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge variant="secondary" className="cursor-default bg-amber-500/10 text-amber-700">
              <Hourglass className="size-3" /> Correction waiting
            </Badge>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            {pc.summary.map((s) => (
              <p key={s}>{s}</p>
            ))}
            <p className="mt-1 opacity-80">
              &ldquo;{pc.reason}&rdquo;{pc.requested_by_name ? ` — ${pc.requested_by_name}` : ""}
            </p>
          </TooltipContent>
        </Tooltip>
      )}

      {latest && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" onClick={() => setHistoryOpen(true)} title="See corrections">
              <Badge variant="secondary" className="hover:bg-muted cursor-pointer bg-emerald-500/10 text-emerald-700">
                <History className="size-3" /> Corrected{edits > 1 ? ` ×${edits}` : ""}
              </Badge>
            </button>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            {latest.summary.map((s) => (
              <p key={s}>{s}</p>
            ))}
            <p className="mt-1 opacity-80">
              &ldquo;{latest.reason}&rdquo;{latest.requested_by_name ? ` — asked by ${latest.requested_by_name}` : ""}{latest.decided_by_name ? `, approved by ${latest.decided_by_name}` : ""}
            </p>
          </TooltipContent>
        </Tooltip>
      )}
      {!latest && edits > 0 && (
        <button type="button" onClick={() => setHistoryOpen(true)} title="See corrections">
          <Badge variant="secondary" className="hover:bg-muted cursor-pointer bg-emerald-500/10 text-emerald-700">
            <History className="size-3" /> Corrected{edits > 1 ? ` ×${edits}` : ""}
          </Badge>
        </button>
      )}

      {rejected && !pc && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge variant="secondary" className="cursor-default bg-destructive/10 text-destructive">
              <X className="size-3" /> Correction rejected
            </Badge>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            {rejected.summary.map((s) => (
              <p key={s}>{s}</p>
            ))}
            <p className="mt-1 opacity-80">&ldquo;{rejected.reason}&rdquo;</p>
            {rejected.reject_reason && <p className="mt-1">Reason: {rejected.reject_reason}</p>}
            {rejected.decided_by_name && <p className="mt-1 opacity-80">by {rejected.decided_by_name}</p>}
          </TooltipContent>
        </Tooltip>
      )}

      <PaymentEditsDialog paymentId={p.id} open={historyOpen} onClose={() => setHistoryOpen(false)} />
    </>
  );
}

const CHANGE_TONE: Record<ApiPaymentChangeStatus, string> = {
  pending: "bg-amber-500/10 text-amber-700",
  approved: "bg-emerald-500/15 text-emerald-700",
  rejected: "bg-destructive/10 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
  outdated: "bg-orange-500/10 text-orange-700",
};

export function ChangeStatusBadge({ change }: { change: Pick<ApiPaymentChange, "status" | "status_display"> }) {
  return (
    <Badge variant="secondary" className={CHANGE_TONE[change.status]}>
      {change.status_display}
    </Badge>
  );
}

/** A payment's corrections, every status, newest first. */
export function PaymentEditsDialog({
  paymentId,
  open,
  onClose,
}: {
  paymentId: number;
  open: boolean;
  onClose: () => void;
}) {
  const q = usePaymentChanges({ payment: paymentId, page_size: 50 }, open);
  const rows = q.data?.results ?? [];
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Corrections for this payment</DialogTitle>
        </DialogHeader>
        {q.isLoading ? (
          <Skeleton className="h-20 w-full" />
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground py-4 text-sm">No corrections.</p>
        ) : (
          <ul className="divide-border max-h-[60vh] divide-y overflow-y-auto">
            {rows.map((c) => (
              <li key={c.id} className="space-y-1 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ChangeStatusBadge change={c} />
                  <span className="text-muted-foreground text-xs">
                    {formatDateTime(c.created_at)}
                    {c.requested_by_name ? ` · asked by ${c.requested_by_name}` : ""}
                  </span>
                </div>
                {c.summary.map((s) => (
                  <p key={s} className="text-sm">
                    {s}
                  </p>
                ))}
                <p className="text-muted-foreground text-xs">&ldquo;{c.reason}&rdquo;</p>
                {c.decided_by_name && c.status !== "pending" && (
                  <p className="text-muted-foreground text-xs">
                    {c.status_display} by {c.decided_by_name}
                    {c.decided_at ? `, ${formatDateTime(c.decided_at)}` : ""}
                    {c.reject_reason ? `: "${c.reject_reason}"` : ""}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
