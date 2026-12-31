import { CheckCircle2, PencilLine, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { MentorPaymentDialog } from "@/components/mentor-payment-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useRole } from "@/context/role";
import { useDeleteMentorPayment, useSaveMentorPayment } from "@/hooks/use-mentor-payments";
import { apiErrorMessage } from "@/lib/api";
import { formatDate, formatNPR } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import type { CourseBatch } from "@/types";
import type { BatchMentorTotals, MentorPayment, MentorPaymentStatus } from "@/types/mentor-payments";

const STATUS_STYLE: Record<MentorPaymentStatus, string> = {
  to_pay: "border-amber-200 bg-amber-50 text-amber-800",
  paid: "border-emerald-200 bg-emerald-50 text-emerald-700",
  counted: "border-border bg-muted text-muted-foreground",
};

function npr(value: string | null | undefined) {
  return formatNPR(Number(value ?? 0));
}

/** "20 × NPR 1,386", or what there is of it. */
function sessionsText(p: MentorPayment) {
  const sessions = p.sessions != null ? String(Number(p.sessions)) : null;
  const rate = p.rate != null ? npr(p.rate) : null;
  if (sessions && rate) return `${sessions} × ${rate}`;
  if (sessions) return `${sessions} sessions`;
  return rate ? `${rate}/session` : "—";
}

/**
 * The batch money panel's Mentor payments block: what its mentors are paid
 * (external) or counted (internal). These are inside the batch's costs and profit.
 */
export function BatchMentorPayments({
  batch,
  payments,
  totals,
}: {
  batch: CourseBatch;
  payments: MentorPayment[];
  totals?: BatchMentorTotals;
}) {
  const { can } = useRole();
  const canAdd = can("mentor_payments.add");
  const canChange = can("mentor_payments.change");
  const canDelete = can("mentor_payments.delete");
  const save = useSaveMentorPayment();
  const remove = useDeleteMentorPayment();
  const [dialog, setDialog] = useState<{ payment: MentorPayment | null } | null>(null);
  const [deleting, setDeleting] = useState<MentorPayment | null>(null);
  const dialogBatch = { id: batch.id, name: batch.name, start_date: batch.start_date };

  function markPaid(p: MentorPayment) {
    save.mutate(
      { id: p.id, body: { status: "paid" } },
      { onError: (e) => toast.error(apiErrorMessage(e, "Could not mark it paid")) },
    );
  }

  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Mentor payments</h3>
        {canAdd && (
          <Button size="sm" variant="outline" onClick={() => setDialog({ payment: null })}>
            <Plus /> Add mentor payment
          </Button>
        )}
      </div>
      {payments.length ? (
        <>
          <ul className="divide-border divide-y">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                    {p.mentor_name}
                    {p.internal && <Badge variant="secondary">Internal</Badge>}
                    <span className="text-muted-foreground font-normal">· {p.part_display || "One-off"}</span>
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {sessionsText(p)}
                    {p.due_on ? ` · ${p.internal ? "for" : "due"} ${formatDate(p.due_on)}` : ""}
                    {p.status === "paid" && p.paid_on ? ` · paid ${formatDate(p.paid_on)}` : ""}
                    {p.note ? ` · ${p.note}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-medium tabular-nums">{npr(p.amount)}</span>
                  <span
                    className={cn(
                      "inline-flex rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
                      STATUS_STYLE[p.status],
                    )}
                  >
                    {p.status === "counted" ? "Counted" : p.status_display}
                  </span>
                  {canChange && p.status === "to_pay" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7"
                      loading={save.isPending && save.variables?.id === p.id}
                      disabled={save.isPending}
                      onClick={() => markPaid(p)}
                    >
                      <CheckCircle2 /> Mark paid
                    </Button>
                  )}
                  {canChange && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label={`Edit ${p.mentor_name}'s payment`}
                      onClick={() => setDialog({ payment: p })}
                    >
                      <PencilLine />
                    </Button>
                  )}
                  {canDelete && p.status !== "paid" && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label={`Delete ${p.mentor_name}'s payment`}
                      onClick={() => setDeleting(p)}
                    >
                      <Trash2 className="text-destructive" />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {totals && (
            <p className="text-muted-foreground border-t pt-2 text-xs tabular-nums">
              Paid {npr(totals.paid)} · To pay {npr(totals.to_pay)} · Counted {npr(totals.counted)} ·{" "}
              <span className="text-foreground font-medium">Total {npr(totals.total)}</span>
            </p>
          )}
        </>
      ) : (
        <p className="text-muted-foreground py-3 text-sm">No mentor payments.</p>
      )}

      <MentorPaymentDialog
        open={dialog != null}
        onClose={() => setDialog(null)}
        batch={dialogBatch}
        payment={dialog?.payment ?? null}
      />
      <AlertDialog open={deleting != null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this mentor payment?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting
                ? `${deleting.mentor_name} · ${deleting.part_display || "One-off"} · ${npr(deleting.amount)}`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              onClick={() => {
                if (deleting) remove.mutate(deleting.id);
                setDeleting(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
