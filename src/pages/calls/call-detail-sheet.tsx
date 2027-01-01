import { MessageCircle, PhoneIncoming, PhoneOutgoing, PlayCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import { formatDateTime, formatPhone } from "@/lib/leads-format";
import type { ApiCall } from "@/types/calls-api";

function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-muted-foreground text-xs">{label}</p>
      <div className="text-sm break-words whitespace-pre-wrap">{value || "—"}</div>
    </div>
  );
}

/** MM:SS for calls that have no backend formatted duration yet. */
function mmss(total: number) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Full details of one call from the list; no extra API call. */
export function CallDetailSheet({
  call,
  onClose,
}: {
  call: ApiCall | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={call != null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-lg">
        {call && (
          <>
            <SheetHeader>
              <SheetTitle>{call.lead_name || "Call details"}</SheetTitle>
              <SheetDescription>{formatDateTime(call.call_timestamp)}</SheetDescription>
            </SheetHeader>

            <SheetBody>
              <div className="grid grid-cols-2 gap-3 rounded-xl border p-3">
                <Field label="Date and time" value={formatDateTime(call.call_timestamp)} />
                <Field
                  label="Direction"
                  value={
                    <span className="inline-flex items-center gap-1.5">
                      {call.direction === "whatsapp" ? (
                        <MessageCircle className="size-4" />
                      ) : call.direction === "outbound" ? (
                        <PhoneOutgoing className="text-brand size-4" />
                      ) : (
                        <PhoneIncoming className="size-4 text-emerald-600" />
                      )}
                      {call.direction === "whatsapp"
                        ? "WhatsApp"
                        : call.direction === "outbound"
                          ? "Outbound"
                          : "Inbound"}
                    </span>
                  }
                />
                <Field
                  label="Lead"
                  value={
                    call.lead_name ? (
                      <>
                        <Link to={`/leads/${call.lead}`} className="font-semibold hover:underline">
                          {call.lead_name}
                        </Link>
                        {call.lead_reference_number && (
                          <p className="text-muted-foreground font-mono text-xs">
                            {call.lead_reference_number}
                          </p>
                        )}
                      </>
                    ) : null
                  }
                />
                <Field label="Phone" value={call.phone_number ? formatPhone(call.phone_number) : null} />
                <Field label="Caller" value={call.caller} />
                <Field label="Logged by" value={call.created_by_name} />
                <Field
                  label="Duration"
                  value={call.duration_formatted ?? mmss(call.duration_seconds ?? 0)}
                />
                <Field
                  label="Outcome"
                  value={call.outcome ? <OutcomeBadge outcome={call.outcome} /> : null}
                />
                <div className="col-span-2">
                  <Field label="Notes" value={call.notes} />
                </div>
                <div className="col-span-2">
                  <Field label="Next action" value={call.next_action} />
                </div>
                <Field
                  label="Next follow-up"
                  value={call.next_followup_at ? formatDateTime(call.next_followup_at) : null}
                />
                <Field
                  label="Recording"
                  value={
                    call.recording_url ? (
                      <a
                        href={call.recording_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-brand inline-flex items-center gap-1 hover:underline"
                      >
                        <PlayCircle className="size-4" />
                        Open recording
                      </a>
                    ) : call.recording ? (
                      <CallRecordingPlayer
                        leadId={call.lead}
                        callId={call.id}
                        seconds={call.recording.duration_seconds}
                      />
                    ) : null
                  }
                />
              </div>
            </SheetBody>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
