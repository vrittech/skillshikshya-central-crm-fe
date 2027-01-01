import {
  ArrowLeftRight,
  Ban,
  Check,
  FilePenLine,
  FileText,
  MoreHorizontal,
  Trash2,
  Undo2,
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
import { canRequestCorrection, useDecidePaymentChange } from "@/hooks/use-payment-changes";
import { formatNPR } from "@/lib/leads-format";
import {
  PaymentCorrectionDialog,
  type CorrectablePayment,
  type CorrectionMoney,
} from "./payment-correction";
import { AccountChips } from "./payment-fields";

/**
 * One payment's "…" menu: Request correction (lead.change_payment; someone
 * else approves it), Withdraw correction request (the person who asked),
 * Confirm (pending -> successful), Create receipt (a successful payment whose
 * receipt was cancelled), Change account and Void (both need a reason), and
 * Delete (for good, with a reason). Payments are never edited directly.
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
  money,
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
  /** The payment's fields, for a correction request. Left out: no item. */
  edit?: Omit<
    CorrectablePayment,
    "id" | "leadId" | "enrollmentId" | "status" | "amount" | "account" | "account_name"
  >;
  /** The enrollment's money figures, to check a new amount before Save. */
  money?: CorrectionMoney;
}) {
  const { can } = useRole();
  const { hasPerm } = useAuth();
  const manage = can("payment.manage");
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const editable: CorrectablePayment | null = edit
    ? { ...edit, id: paymentId, leadId, enrollmentId, status, amount, account: accountId, account_name: accountName }
    : null;
  const showCorrection = !!editable && hasPerm("lead.change_payment") && canRequestCorrection(editable);
  const [voidOpen, setVoidOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const canDelete = hasPerm("lead.delete_payment");
  const del = useDeletePayment();
  const [accountOpen, setAccountOpen] = useState(false);
  const [newAccount, setNewAccount] = useState<number | null>(null);
  const mutation = usePaymentAction();
  const changeAccount = useChangePaymentAccount();
  const decide = useDecidePaymentChange();
  const ids = { leadId, enrollmentId, id: paymentId };
  const canVoid = status === "pending" || status === "successful";
  const needsReceipt = status === "successful" && receiptNumber === null;

  const pendingId = edit?.pending_change ?? null;
  const canWithdraw = pendingId != null && !!edit?.pending_change_mine;

  // Everything sits in one "…" menu, in this order.
  const main = [
    showCorrection && (
      <DropdownMenuItem key="correct" onSelect={() => setCorrectionOpen(true)}>
        <FilePenLine /> Request correction
      </DropdownMenuItem>
    ),
    canWithdraw && (
      <DropdownMenuItem
        key="withdraw-correction"
        disabled={decide.isPending}
        onSelect={() => pendingId != null && decide.mutate({ id: pendingId, action: "withdraw" })}
      >
        <Undo2 /> Withdraw correction request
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
      {editable && (
        <PaymentCorrectionDialog
          open={correctionOpen}
          onClose={() => setCorrectionOpen(false)}
          payment={editable}
          money={money}
        />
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
