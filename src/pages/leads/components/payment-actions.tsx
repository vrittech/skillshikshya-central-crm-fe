import {
  ArrowLeftRight,
  Ban,
  Check,
  CheckCheck,
  FileText,
  Loader2,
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
import {
  canRequestCorrection,
  useDecidePaymentCorrection,
  usePaymentCorrectionRights,
} from "@/hooks/use-payment-changes";
import { formatNPR } from "@/lib/leads-format";
import type { ApiEnrollment } from "@/types/leads-api";
import type { CorrectionPayment } from "./payment-correction";
import {
  PaymentCorrectionDialog,
  RejectCorrectionDialog,
} from "./payment-correction";
import { AccountChips } from "./payment-fields";

type CorrectionDetails = Pick<
  CorrectionPayment,
  | "payment_date"
  | "transaction_reference"
  | "notes"
  | "payment_method"
  | "pending_correction"
  | "correction_count"
  | "latest_correction"
  | "my_rejected_correction"
> & { enrollment?: ApiEnrollment };

/**
 * One payment's "…" menu:
 * - Request correction (needs Payment: Edit / lead.change_payment);
 * - Approve / Reject a waiting correction (approval right, never your own);
 * - Withdraw your own waiting request;
 * - Confirm (pending -> successful), Create receipt, Change account and Void
 *   (all need Payment: Edit), and Delete (with its own right).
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
  correction,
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
  /** The payment's fields, to request a correction. Left out: no correction item. */
  correction?: CorrectionDetails;
}) {
  const { can } = useRole();
  const manage = can("payment.manage");
  const rights = usePaymentCorrectionRights();
  const { user, hasPerm } = useAuth();
  const canDelete = hasPerm("lead.delete_payment");

  const correctionPayment: CorrectionPayment | null = correction
    ? {
        ...correction,
        id: paymentId,
        leadId,
        enrollmentId,
        status,
        amount,
        account: accountId,
        account_name: accountName,
      }
    : null;
  const waiting = correctionPayment?.pending_correction ?? null;
  const showRequest =
    !!correctionPayment && rights.ask && canRequestCorrection(correctionPayment);
  const canDecideCorrection =
    !!waiting && rights.decide && waiting.requested_by !== user?.id;
  const canWithdrawCorrection =
    !!waiting && waiting.requested_by != null && waiting.requested_by === user?.id;

  const [requestOpen, setRequestOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [newAccount, setNewAccount] = useState<number | null>(null);
  const decideCorrection = useDecidePaymentCorrection();
  const del = useDeletePayment();
  const mutation = usePaymentAction();
  const changeAccount = useChangePaymentAccount();
  const ids = { leadId, enrollmentId, id: paymentId };
  const canVoid = status === "pending" || status === "successful";
  const needsReceipt = status === "successful" && receiptNumber === null;

  // Everything sits in one "…" menu, in this order.
  const main = [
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
    showRequest && (
      <DropdownMenuItem key="correction" onSelect={() => setRequestOpen(true)}>
        <Pencil /> Request correction
      </DropdownMenuItem>
    ),
    canDecideCorrection && waiting && (
      <DropdownMenuItem
        key="approve-correction"
        disabled={decideCorrection.isPending}
        onSelect={() => decideCorrection.mutate({ id: waiting.id, action: "approve" })}
      >
        {decideCorrection.isPending &&
        decideCorrection.variables?.id === waiting.id &&
        decideCorrection.variables.action === "approve" ? (
          <Loader2 className="animate-spin" />
        ) : (
          <CheckCheck />
        )}
        Approve correction
      </DropdownMenuItem>
    ),
    canDecideCorrection && waiting && (
      <DropdownMenuItem
        key="reject-correction"
        disabled={decideCorrection.isPending}
        onSelect={() => setRejectOpen(true)}
      >
        <X /> Reject correction
      </DropdownMenuItem>
    ),
    canWithdrawCorrection && waiting && (
      <DropdownMenuItem
        key="withdraw-correction"
        disabled={decideCorrection.isPending}
        onSelect={() => decideCorrection.mutate({ id: waiting.id, action: "withdraw" })}
      >
        {decideCorrection.isPending &&
        decideCorrection.variables?.id === waiting.id &&
        decideCorrection.variables.action === "withdraw" ? (
          <Loader2 className="animate-spin" />
        ) : (
          <Undo2 />
        )}
        Withdraw request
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
      {correctionPayment && (
        <PaymentCorrectionDialog
          open={requestOpen}
          onClose={() => setRequestOpen(false)}
          payment={correctionPayment}
        />
      )}
      {waiting && (
        <RejectCorrectionDialog
          open={rejectOpen}
          onClose={() => setRejectOpen(false)}
          changeId={waiting.id}
          summary={waiting.summary}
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
