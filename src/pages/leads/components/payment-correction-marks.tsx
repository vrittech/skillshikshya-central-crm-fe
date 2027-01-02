import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { usePaymentAccounts } from "@/hooks/use-lead-config";
import { formatDateTime } from "@/lib/leads-format";
import { CHANGE_LABELS, correctionRows, type ChangeField } from "@/lib/payment-corrections";
import { cn } from "@/lib/utils";
import type { PaymentChangeSummary } from "@/types/payment-changes";

/**
 * A small "Corrected" marker: hovering or tapping it shows the latest
 * correction. Hovering is mouse-only so a tap opens the popover once.
 */
export function CorrectedBadge({
  correction,
  className,
}: {
  correction?: PaymentChangeSummary | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const accountsQ = usePaymentAccounts(open && !!correction);

  if (!correction) return null;
  const rows = correctionRows(correction.changes, correction.snapshot, accountsQ.data?.results ?? []);
  const when = correction.decided_at || correction.created_at;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
          onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
          aria-label="View the latest correction"
          className={cn(
            "inline-flex cursor-pointer rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-sky-800 outline-none hover:bg-sky-500/25 focus-visible:ring-3 focus-visible:ring-ring/50 dark:text-sky-300",
            className,
          )}
        >
          Corrected
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={4}
        className="w-72 max-w-[calc(100vw-2rem)] p-3"
        onClick={(e) => e.stopPropagation()}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <p className="text-xs font-semibold">Latest correction</p>
        <div className="mt-1.5 space-y-1">
          {rows.map((row) => (
            <p key={row.field} className="text-xs break-words">
              <span className="font-medium">{row.label}:</span>{" "}
              <span className="text-muted-foreground line-through decoration-muted-foreground/50">
                {row.before}
              </span>{" "}
              <span aria-hidden>→</span> <span className="font-medium">{row.after}</span>
            </p>
          ))}
        </div>
        {correction.reason && (
          <p className="text-muted-foreground mt-1.5 text-xs break-words">“{correction.reason}”</p>
        )}
        <p className="text-muted-foreground mt-1.5 text-[11px] leading-4">
          {correction.requested_by_name ? `Asked by ${correction.requested_by_name}` : "Asked"}
          {correction.decided_by_name ? ` · Approved by ${correction.decided_by_name}` : ""}
          {when ? ` · ${formatDateTime(when)}` : ""}
        </p>
      </PopoverContent>
    </Popover>
  );
}

/** The requester's own rejected correction and its reason, shown on the payment row. */
export function RejectedCorrectionNote({
  change,
  className,
}: {
  change?: PaymentChangeSummary | null;
  className?: string;
}) {
  if (!change) return null;
  const fields = Object.keys(change.changes ?? {})
    .filter((key): key is ChangeField => key in CHANGE_LABELS)
    .map((key) => CHANGE_LABELS[key])
    .join(", ");
  return (
    <p className={cn("text-muted-foreground mt-0.5 text-xs break-words", className)}>
      Your correction{fields ? ` (${fields})` : ""} was rejected
      {change.decided_by_name ? ` by ${change.decided_by_name}` : ""}
      {change.decided_at ? ` on ${formatDateTime(change.decided_at)}` : ""}: “{change.reject_reason}”
    </p>
  );
}
