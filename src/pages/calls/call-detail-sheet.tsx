import { ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { durationText } from "@/lib/call-time";
import { formatDue, formatNepalDateTime, formatPhone } from "@/lib/leads-format";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import type { ApiCall } from "@/types/calls-api";
import { DirectionLabel } from "./direction-label";

/** One labelled line. An empty value shows "—", so every call has the same lines in the same place. */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] items-start gap-3 py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children || "—"}</dd>
    </div>
  );
}

/**
 * Everything about one call, in a side panel over the list. It reads the row
 * the list already has: no request of its own. Esc or the close button closes it.
 */
export function CallDetailSheet({ call, onClose }: { call: ApiCall | null; onClose: () => void }) {
  return (
    <Sheet open={call != null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent>
        {call && (
          <>
            <SheetHeader className="pr-14">
              <SheetTitle>Call details</SheetTitle>
              <SheetDescription>{call.lead_name} · times are Nepal time</SheetDescription>
            </SheetHeader>
            <SheetBody>
              <dl className="divide-y">
                <Field label="Date and time">{formatNepalDateTime(call.call_timestamp, true)}</Field>
                <Field label="Direction">
                  <DirectionLabel direction={call.direction} />
                </Field>
                <Field label="Lead">
                  <Link to={`/leads/${call.lead}`} className="inline-flex items-center gap-1 font-semibold hover:underline">
                    {call.lead_name} <ExternalLink className="size-3.5" />
                  </Link>
                  {call.lead_reference_number && (
                    <p className="text-muted-foreground font-mono text-xs">{call.lead_reference_number}</p>
                  )}
                </Field>
                <Field label="Phone">{call.phone_number && formatPhone(call.phone_number)}</Field>
                <Field label="Caller">{call.caller_name}</Field>
                <Field label="Logged by">{call.created_by_name}</Field>
                <Field label="Duration">
                  <span className="tabular-nums">{call.duration_formatted}</span>
                  <span className="text-muted-foreground"> · {durationText(call.duration_seconds)}</span>
                </Field>
                <Field label="Outcome">{call.outcome && <OutcomeBadge outcome={call.outcome} />}</Field>
                <Field label="Notes">{call.notes && <span className="whitespace-pre-wrap">{call.notes}</span>}</Field>
                <Field label="Next action">
                  {call.next_action && <span className="whitespace-pre-wrap">{call.next_action}</span>}
                </Field>
                <Field label="Next follow-up">{call.next_followup_at && formatDue(call.next_followup_at)}</Field>
                <Field label="Recording">
                  {(call.recording || call.recording_url) && (
                    <span className="flex flex-wrap items-center gap-3">
                      {call.recording && (
                        <CallRecordingPlayer
                          leadId={call.lead}
                          callId={call.id}
                          seconds={call.recording.duration_seconds}
                        />
                      )}
                      {call.recording_url && (
                        <a
                          href={call.recording_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-brand inline-flex items-center gap-1 hover:underline"
                        >
                          Open recording <ExternalLink className="size-3.5" />
                        </a>
                      )}
                    </span>
                  )}
                </Field>
              </dl>
            </SheetBody>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
