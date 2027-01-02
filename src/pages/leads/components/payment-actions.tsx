import { ArrowLeftRight, Ban, Check, FileText, PencilLine, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { HardDeleteDialog } from "@/components/hard-delete-dialog";
import { ReasonDialog } from "@/components/reason-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/auth";
import { useWithdrawPaymentChange } from "@/hooks/use-payment-changes";
import { useChangePaymentAccount, useDeletePayment, usePaymentAction } from "@/hooks/use-leads";
import { formatNPR } from "@/lib/leads-format";
import { AccountChips } from "./payment-fields";
import { PaymentCorrectionDialog } from "./payment-correction-dialog";

/**
 * Row buttons for one payment: Confirm (pending -> successful), Request
 * correction (someone else approves), Change account and Void (both need a
 * reason), Delete (for good, with a reason) and Create receipt (a successful
 * payment whose receipt was cancelled). The amount is never edited directly: a
 * wrong one is corrected through approval or voided and recorded again.
 */
export function PaymentActions({
  leadId,
  enrollmentId,
  paymentId,
  status,
  amount,
  paymentDate,
  reference,
  notes,
  receiptNumber,
  accountId,
  accountName,
  pendingChange,
  pendingChangeBy,
  remainingAmount,
  pendingTotal,
}: {
  leadId: number;
  enrollmentId: number;
  paymentId: number;
  status: string;
  amount: number;
  paymentDate: string;
  reference?: string | null;
  notes?: string | null;
  /** null: no active receipt. Left out: not known, so the button stays hidden. */
  receiptNumber?: string | null;
  accountId?: number | null;
  accountName?: string;
  /** Waiting correction request id, or null. */
  pendingChange?: number | null;
  /** Who asked for the waiting correction; the requester can withdraw it. */
  pendingChangeBy?: number | null;
  /** Enrollment money, when the row already has it (the lead page does). */
  remainingAmount?: number | null;
  pendingTotal?: number | null;
}) {
  const [voidOpen, setVoidOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [correctOpen, setCorrectOpen] = useState(false);
  const { user, hasPerm } = useAuth();
  const canDelete = hasPerm("lead.delete_payment");
  const canCorrect = (status === "pending" || status === "successful") && hasPerm("lead.change_payment");
  const del = useDeletePayment();
  const withdraw = useWithdrawPaymentChange();
  const canWithdraw =
    pendingChange != null && pendingChangeBy != null && user?.id === pendingChangeBy;
  const [accountOpen, setAccountOpen] = useState(false);
  const [newAccount, setNewAccount] = useState<number | null>(null);
  const mutation = usePaymentAction();
  const changeAccount = useChangePaymentAccount();
  const ids = { leadId, enrollmentId, id: paymentId };
  const canVoid = status === "pending" || status === "successful";
  const needsReceipt = status === "successful" && receiptNumber === null;

  return (
    <>
      {status === "pending" && (
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground size-8"
          title="Confirm payment (money received)"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate({ ...ids, action: "confirm" })}
        >
          <Check />
        </Button>
      )}
      {needsReceipt && (
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground size-8"
          title="Create receipt"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate({ ...ids, action: "receipt" })}
        >
          <FileText />
        </Button>
      )}
      {canCorrect && (
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground size-8"
          title={pendingChange != null ? "Correction already waiting" : "Request correction"}
          aria-label="Request correction"
          disabled={pendingChange != null}
          onClick={() => setCorrectOpen(true)}
        >
          <PencilLine />
        </Button>
      )}
      {canWithdraw && (
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground size-8"
          title="Withdraw correction request"
          aria-label="Withdraw correction request"
          loading={withdraw.isPending && withdraw.variables === pendingChange}
          disabled={withdraw.isPending}
          onClick={() => withdraw.mutate(pendingChange as number)}
        >
          <Undo2 />
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        className="text-muted-foreground size-8"
        title="Change account"
        onClick={() => {
          setNewAccount(null);
          setAccountOpen(true);
        }}
      >
        <ArrowLeftRight />
      </Button>
      {canVoid && (
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground hover:text-destructive size-8"
          title="Void payment"
          onClick={() => setVoidOpen(true)}
        >
          <Ban />
        </Button>
      )}
      {canDelete && (
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground hover:text-destructive size-8"
          title="Delete payment"
          aria-label="Delete payment"
          onClick={() => setDeleteOpen(true)}
        >
          <Trash2 />
        </Button>
      )}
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
      {canCorrect && (
        <PaymentCorrectionDialog
          open={correctOpen}
          onClose={() => setCorrectOpen(false)}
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
