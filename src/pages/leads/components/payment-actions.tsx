import {
  Ban,
  Check,
  CheckCheck,
  FileText,
  History,
  MoreHorizontal,
  Pencil,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useState } from "react";
import { HardDeleteDialog } from "@/components/hard-delete-dialog";
import { ReasonDialog } from "@/components/reason-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/context/auth";
import { useDeletePayment, usePaymentAction } from "@/hooks/use-leads";
import { useDecidePaymentChange } from "@/hooks/use-payment-changes";
import { canRequestCorrection, useDecideCorrection, usePaymentCorrectionRights } from "@/hooks/use-payment-corrections";
import { formatNPR } from "@/lib/leads-format";
import { RequestCorrectionDialog, type CorrectablePayment } from "./payment-correction";
import { PaymentEditsDialog, RejectEditDialog } from "./payment-edit";

/**
 * One payment's "…" menu: Request correction (amount, date, account, reference
 * or note, which someone else approves), Approve / Reject a waiting correction
 * or Withdraw my own, Confirm (pending -> successful), Create receipt (a
 * successful payment whose receipt was cancelled), Void (needs a reason), and
 * Delete (for good, with a reason). The correction items need `edit` (the
 * payment's fields). An edit from before corrections can still be decided.
 */
export function PaymentActions({
  leadId,
  enrollmentId,
  paymentId,
  status,
  amount,
  receiptNumber,
  accountId,
  accountName,
  edit,
}: {
  leadId: number;
  enrollmentId: number;
  paymentId: number;
  status: string;
  amount: number;
  /** null: no active receipt. Left out: not known, so the button stays hidden. */
  receiptNumber?: string | null;
  accountId?: number | null;
  accountName?: string;
  /** The payment's fields, to ask for a correction. Left out: no Request correction. */
  edit?: Omit<CorrectablePayment, "id" | "leadId" | "enrollmentId" | "status" | "amount" | "account" | "account_name">;
}) {
  const rights = usePaymentCorrectionRights();
  const manage = rights.ask;
  const [correctOpen, setCorrectOpen] = useState(false);
  const correctable: CorrectablePayment | null = edit
    ? { ...edit, id: paymentId, leadId, enrollmentId, status, amount, account: accountId, account_name: accountName }
    : null;
  const canAsk = !!correctable && rights.ask && canRequestCorrection(correctable);
  const [voidOpen, setVoidOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { user, hasPerm } = useAuth();
  const canDelete = hasPerm("lead.delete_payment");
  const del = useDeletePayment();
  const mutation = usePaymentAction();
  const ids = { leadId, enrollmentId, id: paymentId };
  const canVoid = status === "pending" || status === "successful";
  const needsReceipt = status === "successful" && receiptNumber === null;

  // The correction waiting on it. Nobody decides their own, the super admin included.
  const wc = edit?.waiting_correction ?? null;
  const myCorrection = !!wc && wc.requested_by != null && wc.requested_by === user?.id;
  const canDecide = !!wc && rights.decide && !myCorrection;
  const decide = useDecideCorrection();
  const [rejectCorrectionOpen, setRejectCorrectionOpen] = useState(false);

  // An edit from before corrections, still waiting.
  const pc = edit?.pending_change ?? null;
  const editCount = edit?.edit_count ?? 0;
  const decideEdit = useDecidePaymentChange();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [editsOpen, setEditsOpen] = useState(false);
  const canCancelEdit = !!pc && pc.requested_by != null && pc.requested_by === user?.id;
  const canDecideEdit = !!pc && rights.decide && !canCancelEdit;

  // Everything sits in one "…" menu, in this order.
  const main = [
    canAsk && (
      <DropdownMenuItem key="correct" onSelect={() => setCorrectOpen(true)}>
        <Pencil /> Request correction
      </DropdownMenuItem>
    ),
    canDecide && (
      <DropdownMenuItem
        key="approve-correction"
        disabled={decide.isPending}
        onSelect={() => decide.mutate({ id: wc.id, action: "approve" })}
      >
        <CheckCheck /> Approve correction
      </DropdownMenuItem>
    ),
    canDecide && (
      <DropdownMenuItem key="reject-correction" onSelect={() => setRejectCorrectionOpen(true)}>
        <X /> Reject correction
      </DropdownMenuItem>
    ),
    myCorrection && (
      <DropdownMenuItem
        key="withdraw-correction"
        disabled={decide.isPending}
        onSelect={() => decide.mutate({ id: wc.id, action: "withdraw" })}
      >
        <Undo2 /> Withdraw my correction
      </DropdownMenuItem>
    ),
    canDecideEdit && (
      <DropdownMenuItem
        key="approve"
        disabled={decideEdit.isPending}
        onSelect={() => decideEdit.mutate({ id: pc.id, action: "approve" })}
      >
        <CheckCheck /> Approve edit
      </DropdownMenuItem>
    ),
    canDecideEdit && (
      <DropdownMenuItem key="reject" onSelect={() => setRejectOpen(true)}>
        <X /> Reject edit
      </DropdownMenuItem>
    ),
    canCancelEdit && (
      <DropdownMenuItem
        key="cancel-edit"
        disabled={decideEdit.isPending}
        onSelect={() => decideEdit.mutate({ id: pc.id, action: "cancel" })}
      >
        <Undo2 /> Cancel my edit
      </DropdownMenuItem>
    ),
    editCount > 0 && (
      <DropdownMenuItem key="edits" onSelect={() => setEditsOpen(true)}>
        <History /> See edits
      </DropdownMenuItem>
    ),
    manage && status === "pending" && (
      <DropdownMenuItem
        key="confirm"
        disabled={mutation.isPending}
        onSelect={() => mutation.mutate({ ...ids, action: "confirm" })}
      >
        <Check /> Confirm payment
      </DropdownMenuItem>
    ),
    manage && needsReceipt && (
      <DropdownMenuItem
        key="receipt"
        disabled={mutation.isPending}
        onSelect={() => mutation.mutate({ ...ids, action: "receipt" })}
      >
        <FileText /> Create receipt
      </DropdownMenuItem>
    ),
  ].filter(Boolean);
  const danger = [
    manage && canVoid && (
      <DropdownMenuItem key="void" variant="destructive" onSelect={() => setVoidOpen(true)}>
        <Ban /> Void payment
      </DropdownMenuItem>
    ),
    canDelete && (
      <DropdownMenuItem key="delete" variant="destructive" onSelect={() => setDeleteOpen(true)}>
        <Trash2 /> Delete payment
      </DropdownMenuItem>
    ),
  ].filter(Boolean);

  return (
    <>
      {main.length + danger.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground size-8 rounded-full"
              title="Payment actions"
              aria-label="Payment actions"
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {main}
            {main.length > 0 && danger.length > 0 && <DropdownMenuSeparator />}
            {danger}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {correctable && (
        <RequestCorrectionDialog open={correctOpen} onClose={() => setCorrectOpen(false)} payment={correctable} />
      )}
      {wc && (
        <ReasonDialog
          open={rejectCorrectionOpen}
          onClose={() => setRejectCorrectionOpen(false)}
          title="Reject correction"
          description={wc.summary.join("; ")}
          confirmLabel="Reject correction"
          destructive
          pending={decide.isPending}
          onConfirm={(reason) =>
            decide.mutate({ id: wc.id, action: "reject", reason }, { onSuccess: () => setRejectCorrectionOpen(false) })
          }
        />
      )}
      {pc && (
        <RejectEditDialog
          open={rejectOpen}
          onClose={() => setRejectOpen(false)}
          changeId={pc.id}
          summary={pc.summary}
        />
      )}
      {editCount > 0 && <PaymentEditsDialog paymentId={paymentId} open={editsOpen} onClose={() => setEditsOpen(false)} />}
      {canDelete && (
        <HardDeleteDialog
          open={deleteOpen}
          onClose={() => setDeleteOpen(false)}
          title={`Delete payment of ${formatNPR(amount)}?`}
          subtitle={accountName}
          warning={
            <>
              <span className="text-destructive font-medium">
                The payment will be deleted{receiptNumber ? ` with its receipt ${receiptNumber}` : " with its receipt"}.
              </span>{" "}
              Paid and left to pay change at once. A &quot;Payment deleted&quot; row stays in the enrollment&apos;s
              history. To keep a record of it instead, Void it.
            </>
          }
          askReason
          confirmLabel="Delete payment"
          pending={del.isPending}
          onConfirm={(reason) => del.mutate({ ...ids, reason }, { onSuccess: () => setDeleteOpen(false) })}
        />
      )}
      <ReasonDialog
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        title="Void payment"
        description={`Amount: ${formatNPR(amount)}`}
        confirmLabel="Void payment"
        destructive
        pending={mutation.isPending}
        onConfirm={(reason) =>
          mutation.mutate({ ...ids, action: "void", reason }, { onSuccess: () => setVoidOpen(false) })
        }
      />
    </>
  );
}
