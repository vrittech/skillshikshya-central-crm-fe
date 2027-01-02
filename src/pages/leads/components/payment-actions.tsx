import {
  ArrowLeftRight,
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
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { useChangePaymentAccount, useDeletePayment, usePaymentAction } from "@/hooks/use-leads";
import { formatNPR } from "@/lib/leads-format";
import { AccountChips } from "./payment-fields";
import { canEditPayment, useDecidePaymentChange, usePaymentEditRights } from "@/hooks/use-payment-changes";
import { PaymentEditDialog, PaymentEditsDialog, RejectEditDialog, type EditablePayment } from "./payment-edit";

/**
 * One payment's "…" menu: Edit (at once, or asked for and approved; with a
 * reason), Approve / Reject / Cancel a waiting edit, See edits, Confirm
 * (pending -> successful), Create receipt (a successful payment whose receipt
 * was cancelled), Change account and Void (both need a reason), and Delete (for
 * good, with a reason). The edit items need `edit` (the payment's fields); the
 * rest need Payment: Edit.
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
  /** The payment's fields, to edit it (or ask for an edit). Left out: no Edit button. */
  edit?: Omit<EditablePayment, "id" | "leadId" | "enrollmentId" | "status" | "amount" | "account" | "account_name">;
}) {
  const { can } = useRole();
  const manage = can("payment.manage");
  const rights = usePaymentEditRights();
  const [editOpen, setEditOpen] = useState(false);
  const editable: EditablePayment | null = edit
    ? { ...edit, id: paymentId, leadId, enrollmentId, status, amount, account: accountId, account_name: accountName }
    : null;
  const showEdit = !!editable && rights.request && canEditPayment(editable);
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

  const pc = edit?.pending_change ?? null;
  const editCount = edit?.edit_count ?? 0;
  const decideEdit = useDecidePaymentChange();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [editsOpen, setEditsOpen] = useState(false);
  const canDecideEdit = !!pc && rights.approve && pc.requested_by !== user?.id;
  const canCancelEdit = !!pc && pc.requested_by != null && pc.requested_by === user?.id;

  // Everything sits in one "…" menu, in this order.
  const main = [
    showEdit && (
      <DropdownMenuItem key="edit" onSelect={() => setEditOpen(true)}>
        <Pencil /> Request correction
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
      {editable && <PaymentEditDialog open={editOpen} onClose={() => setEditOpen(false)} payment={editable} />}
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
