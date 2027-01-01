import {
  ArrowLeftRight,
  Ban,
  Check,
  CheckCheck,
  FileText,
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
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { useChangePaymentAccount, useDeletePayment, usePaymentAction } from "@/hooks/use-leads";
import { formatNPR } from "@/lib/leads-format";
import { AccountChips } from "./payment-fields";
import { canCorrect, useCorrectionRights, useDecideCorrection } from "@/hooks/use-payment-changes";
import { RejectCorrectionDialog, RequestCorrectionDialog, type CorrectablePayment } from "./payment-correction";

/**
 * One payment's "…" menu: Request correction (someone else approves it),
 * Approve / Reject / Withdraw a waiting one, Confirm (pending -> successful),
 * Create receipt (a successful payment whose receipt was cancelled), Change
 * account and Void (both need a reason), and Delete (for good, with a reason).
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
  payment,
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
  payment: CorrectablePayment;
}) {
  const { can } = useRole();
  const manage = can("payment.manage");
  const [voidOpen, setVoidOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { user, hasPerm } = useAuth();
  const canDelete = hasPerm("lead.delete_payment");
  const del = useDeletePayment();
  const [accountOpen, setAccountOpen] = useState(false);
  const [newAccount, setNewAccount] = useState<number | null>(null);
  const mutation = usePaymentAction();
  const changeAccount = useChangePaymentAccount();
  const ids = { leadId, enrollmentId, id: paymentId };
  const canVoid = status === "pending" || status === "successful";
  const needsReceipt = status === "successful" && receiptNumber === null;

  const rights = useCorrectionRights();
  const decide = useDecideCorrection();
  const [correctOpen, setCorrectOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const waiting = payment.pending_change;
  const askedByMe = waiting != null && waiting.requested_by === user?.id;

  // Everything sits in one "…" menu, in this order.
  const main = [
    rights.ask && canCorrect(payment) && (
      <DropdownMenuItem key="correct" onSelect={() => setCorrectOpen(true)}>
        <Pencil /> Request correction
      </DropdownMenuItem>
    ),
    waiting && rights.approve && !askedByMe && (
      <DropdownMenuItem
        key="approve"
        disabled={decide.isPending}
        onSelect={() => decide.mutate({ id: waiting.id, action: "approve" })}
      >
        <CheckCheck /> Approve correction
      </DropdownMenuItem>
    ),
    waiting && rights.approve && !askedByMe && (
      <DropdownMenuItem key="reject" onSelect={() => setRejectOpen(true)}>
        <X /> Reject correction
      </DropdownMenuItem>
    ),
    waiting && askedByMe && (
      <DropdownMenuItem
        key="withdraw"
        disabled={decide.isPending}
        onSelect={() => decide.mutate({ id: waiting.id, action: "withdraw" })}
      >
        <Undo2 /> Withdraw correction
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
    manage && (
      <DropdownMenuItem
        key="account"
        onSelect={() => {
          setNewAccount(null);
          setAccountOpen(true);
        }}
      >
        <ArrowLeftRight /> Change account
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
      <RequestCorrectionDialog
        open={correctOpen}
        onClose={() => setCorrectOpen(false)}
        payment={payment}
        leadId={leadId}
        enrollmentId={enrollmentId}
      />
      <RejectCorrectionDialog change={rejectOpen ? waiting : null} onClose={() => setRejectOpen(false)} />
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
      <ReasonDialog
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        title="Change account"
        description={`${formatNPR(amount)}${accountName ? ` · now in ${accountName}` : ""}`}
        confirmLabel="Change account"
        pending={changeAccount.isPending}
        confirmDisabled={newAccount == null}
        onConfirm={(reason) =>
          newAccount != null &&
          changeAccount.mutate(
            { ...ids, account: newAccount, reason },
            { onSuccess: () => setAccountOpen(false) },
          )
        }
      >
        <div className="grid gap-2">
          <Label>New account</Label>
          <AccountChips value={newAccount} onChange={setNewAccount} exclude={accountId} remember={false} />
        </div>
      </ReasonDialog>
    </>
  );
}
