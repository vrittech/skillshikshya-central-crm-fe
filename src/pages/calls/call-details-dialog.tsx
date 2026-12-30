import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDateTime, formatDuration, formatPhone } from "@/lib/leads-format";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import type { ApiCall } from "@/types/calls-api";

export function CallDetailsDialog({ call, onClose }: { call: ApiCall | null; onClose: () => void }) {
  return (
    <Dialog open={call !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      {call && (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Call details</DialogTitle>
            <DialogDescription>Call #{call.id}</DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
            <div><dt className="text-muted-foreground">Lead</dt><dd><Link className="font-medium hover:underline" to={`/leads/${call.lead}`} onClick={onClose}>{call.lead_name}</Link>{call.lead_reference_number && <p className="text-muted-foreground text-xs">{call.lead_reference_number}</p>}</dd></div>
            <div><dt className="text-muted-foreground">Date and time</dt><dd>{formatDateTime(call.call_timestamp)}</dd></div>
            <div><dt className="text-muted-foreground">Phone</dt><dd>{call.phone_number ? formatPhone(call.phone_number) : "—"}</dd></div>
            <div><dt className="text-muted-foreground">Direction</dt><dd className="capitalize">{call.direction}</dd></div>
            <div><dt className="text-muted-foreground">Duration</dt><dd>{formatDuration(call.duration_seconds)}</dd></div>
            <div><dt className="text-muted-foreground">Logged by</dt><dd>{call.created_by_name ?? "—"}</dd></div>
            <div><dt className="text-muted-foreground">Caller</dt><dd>{call.caller || "—"}</dd></div>
            <div><dt className="text-muted-foreground">Outcome</dt><dd>{call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}</dd></div>
            <div className="col-span-2"><dt className="text-muted-foreground">Notes</dt><dd className="whitespace-pre-wrap break-words">{call.notes || "—"}</dd></div>
            <div><dt className="text-muted-foreground">Next follow-up</dt><dd>{formatDateTime(call.next_followup_at ?? undefined)}</dd></div>
            <div><dt className="text-muted-foreground">Next action</dt><dd className="whitespace-pre-wrap break-words">{call.next_action || "—"}</dd></div>
            {(call.recording || call.recording_url) && <div className="col-span-2"><dt className="text-muted-foreground">Recording</dt><dd>{call.recording && <CallRecordingPlayer leadId={call.lead} callId={call.id} seconds={call.recording.duration_seconds} />}{call.recording_url && <a className="underline" href={call.recording_url} target="_blank" rel="noreferrer">Open recording</a>}</dd></div>}
          </dl>
        </DialogContent>
      )}
    </Dialog>
  );
}
