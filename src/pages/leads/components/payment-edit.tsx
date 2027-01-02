import { History, Hourglass } from "lucide-react";
import { useEffect, useState } from "react";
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
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useDecidePaymentChange, usePaymentChanges } from "@/hooks/use-payment-changes";
import { formatDateTime } from "@/lib/leads-format";
import type { ApiPaymentChange, ApiPaymentChangeStatus } from "@/types/leads-api";
import type { CorrectablePayment } from "./payment-correction";

/* Payment edits from before corrections: their record, and deciding any still
   waiting. Changing a payment is asked for in payment-correction.tsx. */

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

/**
 * Beside a payment: "Edit waiting" (what and who; Approve / Reject / Cancel
 * are in the row's "…" menu) and "Edited" (its applied edits, on click).
 */
export function PaymentEditState({ payment: p }: { payment: Pick<CorrectablePayment, "id" | "pending_change" | "edit_count"> }) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const pc = p.pending_change;
  const edits = p.edit_count ?? 0;
  if (!pc && edits === 0) return null;
  return (
    <>
      {pc && (
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge variant="secondary" className="cursor-default bg-amber-500/10 text-amber-700">
                <Hourglass className="size-3" /> Edit waiting
              </Badge>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              {pc.summary.map((s) => (
                <p key={s}>{s}</p>
              ))}
              <p className="mt-1 opacity-80">
                “{pc.reason}”{pc.requested_by_name ? ` — ${pc.requested_by_name}` : ""}
              </p>
            </TooltipContent>
          </Tooltip>
        </>
      )}
      {edits > 0 && (
        <button type="button" onClick={() => setHistoryOpen(true)} title="See its edits">
          <Badge variant="secondary" className="hover:bg-muted cursor-pointer">
            <History className="size-3" /> Edited{edits > 1 ? ` ×${edits}` : ""}
          </Badge>
        </button>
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
};

function ChangeStatusBadge({ change }: { change: Pick<ApiPaymentChange, "status" | "status_display"> }) {
  return (
    <Badge variant="secondary" className={CHANGE_TONE[change.status]}>
      {change.status_display}
    </Badge>
  );
}

/** A payment's edits, every status, newest first. */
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
          <DialogTitle>Edits of this payment</DialogTitle>
        </DialogHeader>
        {q.isLoading ? (
          <Skeleton className="h-20 w-full" />
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground py-4 text-sm">No edits.</p>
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
                <p className="text-muted-foreground text-xs">“{c.reason}”</p>
                {c.decided_by_name && c.status !== "pending" && (
                  <p className="text-muted-foreground text-xs">
                    {c.status_display} by {c.decided_by_name}
                    {c.decided_at ? `, ${formatDateTime(c.decided_at)}` : ""}
                    {c.reject_reason ? `: “${c.reject_reason}”` : ""}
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
