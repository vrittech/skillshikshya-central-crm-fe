import { ArrowLeftRight, Ban, Check, FileText } from "lucide-react";
import { useState } from "react";
import { ReasonDialog } from "@/components/reason-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useChangePaymentAccount, usePaymentAction } from "@/hooks/use-leads";
import { formatNPR } from "@/lib/leads-format";
import { AccountChips } from "./payment-fields";

/**
 * Row buttons for one payment: Confirm (pending -> successful), Change account
 * and Void (both need a reason) and Create receipt (a successful payment whose
 * receipt was cancelled). The amount is never edited: a wrong one is voided and
 * the right one recorded again.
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
}) {
  const [voidOpen, setVoidOpen] = useState(false);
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
