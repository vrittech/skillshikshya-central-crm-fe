import { Link } from "react-router-dom";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatDateTime, formatPhone } from "@/lib/leads-format";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import type { ApiCall } from "@/types/calls-api";
import { DIRECTION_LABELS } from "./direction-labels";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="mt-0.5 break-words whitespace-pre-wrap">{children || "—"}</dd>
    </div>
  );
}

/** Everything about one call. The list behind it keeps its filters and scroll. */
export function CallSheet({ call, onClose }: { call: ApiCall | null; onClose: () => void }) {
  return (
    <Sheet open={call != null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent>
        {call && (
          <>
            <SheetHeader className="pr-14">
              <SheetTitle>{call.lead_name}</SheetTitle>
              <SheetDescription>{formatDateTime(call.call_timestamp)}</SheetDescription>
            </SheetHeader>
            <SheetBody>
              <dl className="space-y-4">
                <Field label="Direction">{DIRECTION_LABELS[call.direction]}</Field>
                <Field label="Lead">
                  <Link to={`/leads/${call.lead}`} className="font-semibold hover:underline">
                    {call.lead_name}
                  </Link>
                  {call.lead_reference_number && ` · ${call.lead_reference_number}`}
                </Field>
                <Field label="Phone">{call.phone_number && formatPhone(call.phone_number)}</Field>
                <Field label="Caller">{call.caller}</Field>
                <Field label="Logged by">{call.created_by_name}</Field>
                <Field label="Duration (MM:SS)">{call.duration_formatted}</Field>
                <Field label="Outcome">{call.outcome}</Field>
                <Field label="Notes">{call.notes}</Field>
                <Field label="Next action">{call.next_action}</Field>
                <Field label="Next follow-up">
                  {call.next_followup_at && formatDateTime(call.next_followup_at)}
                </Field>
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
                        <a href={call.recording_url} target="_blank" rel="noreferrer" className="underline">
                          Open recording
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
