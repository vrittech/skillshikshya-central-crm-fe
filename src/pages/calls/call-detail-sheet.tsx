import { useRef } from "react";
import { Link } from "react-router-dom";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatDateTime, formatDue, formatPhone } from "@/lib/leads-format";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import type { ApiCall } from "@/types/calls-api";
import { Direction, Recording } from "./call-parts";

/** An empty field shows "—" and keeps its place, so every call reads the same way. */
function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "col-span-2" : undefined}>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="mt-1 break-words whitespace-pre-wrap">{children || "—"}</dd>
    </div>
  );
}

/** Everything about one call. The list already has it all, so nothing is loaded. */
export function CallDetailSheet({
  call,
  open,
  onClose,
}: {
  /** Kept while the panel slides out, so it doesn't empty first. */
  call: ApiCall | null;
  open: boolean;
  onClose: () => void;
}) {
  // Closing gives the focus back to the row, so the keyboard carries on from there.
  const openedFrom = useRef<Element | null>(null);

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        onOpenAutoFocus={() => {
          openedFrom.current = document.activeElement;
        }}
        onCloseAutoFocus={() => {
          if (openedFrom.current instanceof HTMLElement) openedFrom.current.focus({ preventScroll: true });
        }}
      >
        {call && (
          <>
            <SheetHeader className="pr-14">
              <SheetTitle>Call with {call.lead_name}</SheetTitle>
              <SheetDescription>{formatDateTime(call.call_timestamp)}</SheetDescription>
            </SheetHeader>
            <SheetBody>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
                <Field label="Date and time">{formatDateTime(call.call_timestamp)}</Field>
                <Field label="Direction">
                  <Direction direction={call.direction} />
                </Field>
                <Field label="Lead">
                  <Link to={`/leads/${call.lead}`} className="font-semibold hover:underline">
                    {call.lead_name}
                  </Link>
                  {call.lead_reference_number && (
                    <p className="text-muted-foreground font-mono text-xs">{call.lead_reference_number}</p>
                  )}
                </Field>
                <Field label="Phone">{call.phone_number && formatPhone(call.phone_number)}</Field>
                <Field label="Caller">{call.caller}</Field>
                <Field label="Logged by">{call.created_by_name}</Field>
                <Field label="Duration">{call.duration_formatted}</Field>
                <Field label="Outcome">{call.outcome && <OutcomeBadge outcome={call.outcome} />}</Field>
                <Field label="Notes" wide>
                  {call.notes}
                </Field>
                <Field label="Next action" wide>
                  {call.next_action}
                </Field>
                <Field label="Next follow-up">{formatDue(call.next_followup_at)}</Field>
                <Field label="Recording">
                  <Recording call={call} />
                </Field>
              </dl>
            </SheetBody>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
