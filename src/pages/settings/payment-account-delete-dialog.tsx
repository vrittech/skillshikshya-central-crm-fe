import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { paymentAccountHooks, useMoveAndDeleteAccount } from "@/hooks/use-lead-config";
import { globalListsService } from "@/services/global-lists.service";
import type { ApiPaymentAccount } from "@/types/leads-api";

/**
 * Deleting a payment account. One with payments can't simply go: its payments
 * move to another account first (each move is logged on its enrollment).
 */
export function PaymentAccountDeleteDialog({
  account,
  accounts,
  onClose,
}: {
  account: ApiPaymentAccount | null;
  accounts: ApiPaymentAccount[];
  onClose: () => void;
}) {
  const [moveTo, setMoveTo] = useState("");
  const remove = paymentAccountHooks.useRemove();
  const moveAndDelete = useMoveAndDeleteAccount();
  const usedQ = useQuery({
    queryKey: ["payments", "account-count", account?.id],
    queryFn: () => globalListsService.payments({ account: account?.id, page_size: 1 }),
    enabled: account != null,
  });
  const used = usedQ.data?.count ?? 0;
  const targets = accounts.filter((a) => a.is_active && a.id !== account?.id);
  const pending = remove.isPending || moveAndDelete.isPending;

  useEffect(() => {
    if (account) setMoveTo("");
  }, [account]);

  function submit() {
    if (!account) return;
    if (used === 0) remove.mutate(account.id, { onSuccess: onClose });
    else if (moveTo) moveAndDelete.mutate({ id: account.id, moveTo: Number(moveTo) }, { onSuccess: onClose });
  }

  return (
    <Dialog open={account != null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Delete "{account?.name}"?</DialogTitle>
          {usedQ.isLoading ? (
            <Skeleton className="h-4 w-48" />
          ) : (
            <DialogDescription>
              {used === 0
                ? "No payments use this account."
                : `${used} payment${used === 1 ? " uses" : "s use"} this account.`}
            </DialogDescription>
          )}
        </DialogHeader>
        {used > 0 && (
          <div className="grid gap-2">
            <Label required>Move them to</Label>
            <Select value={moveTo} onValueChange={setMoveTo}>
              <SelectTrigger aria-label="Move them to" className="w-full">
                <SelectValue placeholder="Pick an account" />
              </SelectTrigger>
              <SelectContent>
                {targets.map((a) => (
                  <SelectItem key={a.id} value={String(a.id)}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            loading={pending}
            disabled={pending || usedQ.isLoading || (used > 0 && !moveTo)}
            onClick={submit}
          >
            {used > 0 ? "Move and delete" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
